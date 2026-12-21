/**
 * Features for hosts: a webhook trigger with no path, the guard for a host's
 * own fetch, token refresh claims and the runtime's webhook handler, each
 * checked as a host would use it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createTestRuntime, fakeCredentials } from '../testing';
import { guardedFetch, guardUrl, pinnedFetch, type FetchLike } from '../steps-external';
import { validate } from '../format/validate';
import { createWebhookHandler } from './webhooks';
import type { WorkflowDefinition } from '../format/types';

const T = 'tenant_a';
const hook = (settings: Record<string, unknown>): WorkflowDefinition => ({
  id: 'wf_hook',
  schemaVersion: 1,
  name: 'Hook',
  nodes: [
    { id: 'hook', type: 'trigger.webhook', settings },
    { id: 'v', type: 'util.set', settings: { name: 'x', value: '{{hook.body.ok}}' } },
  ],
  edges: [{ id: 'e1', from: 'hook', to: 'v' }],
});

describe('a webhook trigger with no path', () => {
  it('validates, activates and takes deliveries, for a host that gives each workflow its own address', async () => {
    const def = hook({ auth: 'token', method: 'POST' });
    // Regression: `path` was required, though nothing reads it.
    expect(validate(def).issues.filter((i) => i.level === 'error')).toEqual([]);
    const credentials = fakeCredentials({ secrets: { [T]: { 'webhook:wf_hook': 'tok_123456' } } });
    const h = createTestRuntime({ credentials });
    await h.runtime.activate(def, { tenantId: T });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock });
    const res = await handle({ tenantId: T, workflowId: 'wf_hook', method: 'POST', headers: { 'x-webhook-token': 'tok_123456' }, body: '{"ok":true}' });
    expect(res.status).toBe(202);
    await h.settle();
    expect((await h.runtime.get(T, res.body.runId!))!.status).toBe('succeeded');
  });
});

describe('the guard, for a host with its own fetch', () => {
  let server: Server;
  let port = 0;
  const hits: string[] = [];
  beforeAll(async () => {
    server = createServer((req, res) => {
      hits.push(req.url ?? '');
      if (req.url === '/away') res.writeHead(302, { location: `http://public.test:${port}/landed` }).end();
      else res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it('keeps the default’s pinning for what a host’s own fetch hands on', async () => {
    hits.length = 0;
    // A public name that resolves to a private address the second time: DNS rebinding.
    let n = 0;
    const guard = { resolveHost: async () => (n++ === 0 ? ['93.184.216.34'] : ['127.0.0.1']) };
    const pinned = pinnedFetch(guard);
    const fakes: FetchLike = async () => new Response('fake');
    const own: FetchLike = (url, init) => (new URL(url).hostname === 'fakes.test' ? fakes(url, init) : pinned(url, init));
    expect(await (await guardedFetch(new URL('https://fakes.test/x'), { method: 'GET' }, { ...guard, fetch: own })).text()).toBe('fake');
    n = 0;
    await expect(guardedFetch(new URL(`http://rebind.test:${port}/`), { method: 'GET' }, { ...guard, fetch: own })).rejects.toMatchObject({ code: 'http.private' });
    expect(hits).toEqual([]);
  });

  it('goes out over https only with httpsOnly, redirects included, except to hosts the host allows', async () => {
    await expect(guardUrl(new URL('http://api.example.com/x'), { httpsOnly: true })).rejects.toMatchObject({ code: 'http.insecure' });
    await expect(guardUrl(new URL('https://api.example.com/x'), { httpsOnly: true })).resolves.toBeUndefined();
    await expect(guardUrl(new URL('http://api.example.com/x'), {})).resolves.toBeUndefined();
    await expect(guardUrl(new URL('http://billing.internal/x'), { httpsOnly: true, allowHost: (h) => h === 'billing.internal' })).resolves.toBeUndefined();
    // A redirect from an allowed host to a plain-http one is refused at the hop.
    hits.length = 0;
    const o = { httpsOnly: true, allowHost: (h: string) => h === '127.0.0.1' };
    await expect(guardedFetch(new URL(`http://127.0.0.1:${port}/away`), { method: 'GET' }, o)).rejects.toMatchObject({ code: 'http.insecure' });
    expect(hits).toEqual(['/away']);
  });
});

describe('a token refresh releases its claim when it’s done', () => {
  it('lets the next refresh of the connection claim it at once, not after waiting out the first one’s 30 seconds', async () => {
    const { MemoryQueue, MemoryStorage } = await import('./memory');
    const { createRuntime } = await import('./engine');
    let refreshes = 0;
    // Each refresh's token expires within the 30 seconds the runtime refreshes ahead, so the next run refreshes again.
    let expiresAt = '2000-01-01T00:00:00.000Z';
    const credentials = {
      secret: async () => undefined,
      connection: async () => ({ id: 'conn', type: 'http', auth: { kind: 'oauth2' as const, accessToken: `at_${refreshes}`, expiresAt } }),
      refresh: async () => {
        refreshes++;
        expiresAt = new Date(Date.now() + 5_000).toISOString();
        return { id: 'conn', type: 'http', auth: { kind: 'oauth2' as const, accessToken: `at_${refreshes}`, expiresAt } };
      },
    };
    const storage = new MemoryStorage();
    const claims: boolean[] = [];
    const claimOnce = storage.claimOnce.bind(storage);
    storage.claimOnce = async (key, ttl) => {
      const got = await claimOnce(key, ttl);
      if (key.includes('refresh')) claims.push(got);
      return got;
    };
    const rt = createRuntime({ storage, queue: new MemoryQueue(), credentials, handlers: { 'app.use': async (ctx) => (await ctx.connection('conn'), { output: {} }) } });
    rt.registry.register({ type: 'app.use', version: 1, label: 'Use', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
    const def = { id: 'wf_tok', schemaVersion: 1, name: 'Tok', nodes: [{ id: 'start', type: 'trigger.manual', settings: {} }, { id: 'use', type: 'app.use', settings: {} }], edges: [{ id: 'e1', from: 'start', to: 'use' }] };
    for (let i = 0; i < 2; i++) {
      const r = await rt.start(def, {}, { tenantId: T });
      await rt.drain();
      expect((await rt.get(T, r.id))!.status).toBe('succeeded');
    }
    expect(refreshes).toBe(2);
    // Regression: the second claim failed until the first's 30 seconds were up, so it waited 10 seconds and refreshed anyway.
    expect(claims).toEqual([true, true]);
  });
});

describe('webhooks from the runtime', () => {
  it('answers deliveries on the runtime’s own storage, credentials and clock, with no second set of adapters', async () => {
    const credentials = fakeCredentials({ secrets: { [T]: { 'webhook:wf_hook': 'tok_123456' } } });
    const h = createTestRuntime({ credentials });
    await h.runtime.activate(hook({ auth: 'token', method: 'POST' }), { tenantId: T });
    const handle = h.runtime.webhooks();
    const res = await handle({ tenantId: T, workflowId: 'wf_hook', method: 'POST', headers: { 'x-webhook-token': 'tok_123456' }, body: '{"ok":true}' });
    expect(res.status).toBe(202);
    await h.settle();
    expect((await h.runtime.get(T, res.body.runId!))!.status).toBe('succeeded');
    // The same checks as createWebhookHandler: a wrong token is refused, and so is an unknown workflow.
    expect((await handle({ tenantId: T, workflowId: 'wf_hook', method: 'POST', headers: { 'x-webhook-token': 'nope' }, body: '{}' })).status).toBe(401);
    expect((await handle({ tenantId: T, workflowId: 'wf_none', method: 'POST', headers: {}, body: '{}' })).status).toBe(404);
  });
});
