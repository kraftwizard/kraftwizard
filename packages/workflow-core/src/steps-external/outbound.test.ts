/**
 * The default outbound fetch against a real server on 127.0.0.1 (G-04,
 * G-05): every caller that makes outbound calls resolves the name itself,
 * refuses a private address at connect time, connects to the address it
 * checked, and reads the answer within its limit.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createTestRuntime, fakeCredentials } from '../testing';
import type { Connection } from '../runtime/types';
import type { WorkflowDefinition } from '../format/types';
import { mcpCall } from '../mcp';
import { httpPartner } from '../partners';
import { httpSink, splunkSink, vaultSecrets } from '../ops';
import { builtInHandlers, guardedFetch, type HttpOptions } from './index';

const T = 'tenant_a';
let server: Server;
let port = 0;
const hits: Array<{ url: string; host: string; body: string }> = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      hits.push({ url: req.url ?? '', host: req.headers.host ?? '', body });
      if (req.url?.startsWith('/big')) {
        // 5 MB, a chunk at a time, until the client goes away.
        res.writeHead(200, { 'content-type': 'application/json' });
        let left = 80;
        const more = () => {
          while (left-- > 0) {
            if (!res.write(Buffer.alloc(64 * 1024, 32))) return void res.once('drain', more);
          }
          res.end();
        };
        more();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json', 'x-from': 'loopback' });
      res.end(JSON.stringify({ secret: 'INTERNAL-ADMIN-SECRET', method: req.method, body }));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const flow = (node: { id: string; type: string; settings: Record<string, unknown> }): WorkflowDefinition => ({
  id: 'wf_out',
  schemaVersion: 1,
  name: 'out',
  nodes: [{ id: 'start', type: 'trigger.manual', settings: {} }, node],
  edges: [{ id: 'e1', from: 'start', to: node.id }],
});

async function runStep(node: { id: string; type: string; settings: Record<string, unknown> }, data: Record<string, unknown> = {}, o: HttpOptions = {}) {
  const connections: Connection[] = [{ id: 'conn', type: 'x', auth: { kind: 'bearer', token: 'tok-1' }, data }];
  const h = createTestRuntime({ handlers: { ...builtInHandlers(o), 'mcp.call': mcpCall(o) }, credentials: fakeCredentials({ connections: { [T]: connections } }) });
  const r = await h.runtime.start(flow(node), {}, { tenantId: T });
  await h.settle();
  const run = (await h.runtime.get(T, r.id))!;
  return { run, error: run.steps[node.id]?.attempts.at(-1)?.error };
}

describe('the default outbound fetch (G-04)', () => {
  it('refuses a loopback server through a trailing-dot name', async () => {
    hits.length = 0;
    await expect(guardedFetch(new URL(`http://localhost.:${port}/`), { method: 'GET' }, {})).rejects.toMatchObject({ code: 'http.private' });
    const { error } = await runStep({ id: 'call', type: 'http.request', settings: { url: `http://localhost.:${port}/` } });
    expect(error?.code).toBe('http.private');
    expect(hits).toEqual([]);
  });

  it('refuses a name that resolves to loopback when it connects, with Node’s own resolver', async () => {
    hits.length = 0;
    // Past the name check, as a name no list knows would be: the connection itself refuses.
    const { pinnedFetch } = await import('./pinned');
    await expect(pinnedFetch({})(`http://localhost:${port}/`, { method: 'GET' })).rejects.toMatchObject({ code: 'http.private' });
    expect(hits).toEqual([]);
  });

  it('refuses a public name that resolves again to a private address (DNS rebinding)', async () => {
    hits.length = 0;
    let n = 0;
    const resolveHost = async () => (n++ === 0 ? ['93.184.216.34'] : ['127.0.0.1']);
    await expect(guardedFetch(new URL(`http://rebind.test:${port}/`), { method: 'GET' }, { resolveHost })).rejects.toMatchObject({ code: 'http.private' });
    expect(n).toBe(2);
    expect(hits).toEqual([]);
  });

  it('connects to the address it checked, and answers with a Response', async () => {
    hits.length = 0;
    const o: HttpOptions = { resolveHost: async () => ['127.0.0.1'], allowHost: (h) => h === 'app.test' };
    const res = await guardedFetch(new URL(`http://app.test:${port}/hello?x=1`), { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'hi' }, o);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-from')).toBe('loopback');
    expect(await res.json()).toMatchObject({ method: 'POST', body: 'hi' });
    expect(hits).toEqual([{ url: '/hello?x=1', host: `app.test:${port}`, body: 'hi' }]);
  });

  it('guards every outbound caller: HTTP, Slack, AI, MCP, the partner over HTTP, log sinks and Vault', async () => {
    hits.length = 0;
    const base = `http://localhost.:${port}`;
    const steps = [
      runStep({ id: 'call', type: 'http.request', settings: { url: `${base}/` } }),
      runStep({ id: 'post', type: 'slack.message', settings: { connection: 'conn', channel: '#x', message: 'x' } }, { apiBase: base }),
      runStep({ id: 'ai', type: 'ai.summarize', settings: { connection: 'conn', input: 'x' } }, { baseUrl: base }),
      runStep({ id: 'tool', type: 'mcp.call', settings: { connection: 'conn', tool: 't' } }, { url: `${base}/mcp` }),
    ];
    for (const { error } of await Promise.all(steps)) expect(error?.code).toBe('http.private');
    const input = { tenantId: T, connectionId: 'c', object: 'deal', title: 'x', fields: {}, idempotencyKey: 'k' };
    await expect(httpPartner({ baseUrl: base }).createRecord(input)).rejects.toMatchObject({ code: 'http.private' });
    await expect(httpSink({ url: `${base}/in` }).send([])).rejects.toMatchObject({ code: 'http.private' });
    await expect(splunkSink({ url: base, token: 't' }).send([])).rejects.toMatchObject({ code: 'http.private' });
    await expect(vaultSecrets({ address: base, token: 't', path: (t, n) => `${t}/${n}` })(T, 'K')).rejects.toMatchObject({ code: 'http.private' });
    expect(hits).toEqual([]);
  });

  it('lets a host allow its own internal service, e.g. Vault', async () => {
    hits.length = 0;
    const vault = vaultSecrets({ address: `http://vault.internal:${port}`, token: 't', path: (t, n) => `${t}/${n}`, field: 'secret', resolveHost: async () => ['127.0.0.1'], allowHost: (h) => h === 'vault.internal' });
    // The test server answers `{ secret }` at the top level, not under data.data.
    expect(await vault(T, 'K')).toBeUndefined();
    expect(hits[0].url).toBe('/v1/secret/data/tenant_a/K');
  });
});

describe('response limits on the default fetch (G-05)', () => {
  const o: HttpOptions = { resolveHost: async () => ['127.0.0.1'], allowHost: (h) => h === 'app.test' };

  it('stops reading at the limit instead of buffering the answer', async () => {
    const { error } = await runStep({ id: 'call', type: 'http.request', settings: { url: `http://app.test:${port}/big` } }, {}, { ...o, maxResponseBytes: 256 * 1024 });
    expect(error?.code).toBe('limit.response');
    const tool = await runStep({ id: 'tool', type: 'mcp.call', settings: { connection: 'conn', tool: 't' } }, { url: `http://app.test:${port}/big` }, { ...o, maxResponseBytes: 256 * 1024 });
    expect(tool.error?.code).toBe('limit.response');
    const input = { tenantId: T, connectionId: 'c', object: 'deal', title: 'x', fields: {}, idempotencyKey: 'k' };
    await expect(httpPartner({ ...o, baseUrl: `http://app.test:${port}/big`, maxResponseBytes: 256 * 1024 }).createRecord(input)).rejects.toMatchObject({ code: 'limit.response' });
  });
});
