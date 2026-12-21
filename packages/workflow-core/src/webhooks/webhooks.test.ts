/**
 * The framework adapters (CAT-02): a signed delivery through Fetch, Express
 * and Fastify reaches `createWebhookHandler` byte for byte and its answer
 * goes back with its status, headers and body; a body a parser already
 * turned into an object is refused rather than re-serialised.
 */
import { describe, expect, it } from 'vitest';
import { createTestRuntime, fakeCredentials } from '../testing';
import { createWebhookHandler, signWebhook } from '../runtime/webhooks';
import { expressWebhook, fastifyWebhook, fetchWebhook, type ExpressLikeRequest, type FastifyLikeRequest } from './index';
import type { WorkflowDefinition } from '../format/types';

const T = 'tenant_a';
const SECRET = 'whsec_' + btoa('a-very-secret-key-123');
const hook: WorkflowDefinition = {
  id: 'wf_hook',
  schemaVersion: 1,
  name: 'Hook',
  nodes: [
    { id: 'hook', type: 'trigger.webhook', settings: { path: '/in', auth: 'hmac', method: 'POST' } },
    { id: 'v', type: 'util.set', settings: { name: 'x', value: '{{hook.body.lead.name}}' } },
  ],
  edges: [{ id: 'e1', from: 'hook', to: 'v' }],
};
// Spacing a re-serialised body wouldn't keep: the signature is over these bytes.
const BODY = '{ "lead": { "name": "Ada" } }';

async function setup() {
  const credentials = fakeCredentials({ secrets: { [T]: { 'webhook:wf_hook': SECRET } } });
  const h = createTestRuntime({ credentials });
  await h.runtime.activate(hook, { tenantId: T });
  const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock });
  const ts = String(Math.floor(h.clock.now() / 1000));
  const signed = { 'webhook-id': 'msg_1', 'webhook-timestamp': ts, 'webhook-signature': await signWebhook(SECRET, 'msg_1', ts, BODY), 'content-type': 'application/json' };
  const ran = async (runId: string) => {
    await h.settle();
    return (await h.runtime.get(T, runId))!;
  };
  return { h, handle, signed, ran };
}

/** A reply that records what an Express or Fastify adapter wrote. */
function recorder() {
  const out = { status: 0, headers: {} as Record<string, string>, body: undefined as unknown };
  return {
    out,
    express: { status: (c: number) => (out.status = c), setHeader: (k: string, v: string) => (out.headers[k] = v), json: (b: unknown) => (out.body = b) },
    fastify: { code: (c: number) => (out.status = c), header: (k: string, v: string) => (out.headers[k] = v), send: (b: unknown) => (out.body = b) },
  };
}

describe('webhook adapters (CAT-02)', () => {
  it('Fetch: a Request in, a Response out, with the run ID', async () => {
    const { handle, signed, ran } = await setup();
    const serve = fetchWebhook(handle, (req) => {
      const [, , tenantId, workflowId] = new URL(req.url).pathname.split('/');
      return tenantId && workflowId ? { tenantId, workflowId } : null;
    });
    const res = await serve(new Request(`https://app.example/hooks/${T}/wf_hook?source=crm`, { method: 'POST', headers: signed, body: BODY }));
    expect(res.status).toBe(202);
    expect(res.headers.get('content-type')).toBe('application/json');
    const { runId } = (await res.json()) as { runId: string };
    const run = await ran(runId);
    expect(run.status).toBe('succeeded');
    expect(run.input).toMatchObject({ query: { source: 'crm' }, body: { lead: { name: 'Ada' } } });
    // A tampered body fails verification; no route answers 404.
    expect((await serve(new Request(`https://app.example/hooks/${T}/wf_hook`, { method: 'POST', headers: signed, body: BODY.replace(' ', '') }))).status).toBe(401);
    expect((await serve(new Request('https://app.example/elsewhere', { method: 'POST', body: BODY }))).status).toBe(404);
  });

  it('Express: a raw Buffer body and repeated headers in, status, headers and JSON out', async () => {
    const { h, handle, signed, ran } = await setup();
    const mw = expressWebhook(handle, (req: ExpressLikeRequest & { params: Record<string, string> }) => ({ tenantId: req.params.tenant, workflowId: req.params.workflow }));
    const req = { method: 'POST', params: { tenant: T, workflow: 'wf_hook' }, headers: { ...signed, 'x-forwarded-for': ['10.0.0.1', '10.0.0.2'] }, query: { source: ['crm', 'other'] }, body: Buffer.from(BODY) };
    const r = recorder();
    await mw(req, r.express);
    expect(r.out.status).toBe(202);
    const run = await ran((r.out.body as { runId: string }).runId);
    expect(run.status).toBe('succeeded');
    expect(run.input).toMatchObject({ query: { source: 'crm' }, headers: { 'x-forwarded-for': '10.0.0.1, 10.0.0.2' } });
    // express.json() ran first: the bytes the sender signed are gone.
    const parsed = recorder();
    await mw({ ...req, body: JSON.parse(BODY) as unknown }, parsed.express);
    expect(parsed.out).toMatchObject({ status: 400, body: { error: expect.stringContaining('raw body') } });
    // An answer's headers go back too (Retry-After on a 429).
    const limited = createWebhookHandler({ runtime: { ...h.runtime, inbound: async () => Promise.reject(Object.assign(new Error('slow down'), { retryAfterSeconds: 7 })) }, storage: h.storage, clock: h.clock });
    const slow = recorder();
    await expressWebhook(limited, () => ({ tenantId: T, workflowId: 'wf_hook' }))({ ...req, headers: {} }, slow.express);
    expect(slow.out).toMatchObject({ status: 429, headers: { 'Retry-After': '7' } });
  });

  it('Fastify: a string or rawBody in, code, headers and payload out', async () => {
    const { handle, signed, ran } = await setup();
    const route = fastifyWebhook(handle, (req: FastifyLikeRequest & { params: Record<string, string> }) => ({ tenantId: req.params.tenant, workflowId: req.params.workflow }));
    const r = recorder();
    await route({ method: 'POST', params: { tenant: T, workflow: 'wf_hook' }, headers: signed, body: BODY }, r.fastify);
    expect(r.out.status).toBe(202);
    expect((await ran((r.out.body as { runId: string }).runId)).status).toBe('succeeded');
    // fastify-raw-body keeps the bytes beside the parsed body; the same delivery again is a duplicate.
    const again = recorder();
    await route({ method: 'POST', params: { tenant: T, workflow: 'wf_hook' }, headers: signed, body: JSON.parse(BODY) as unknown, rawBody: BODY }, again.fastify);
    expect(again.out).toMatchObject({ status: 200, body: { duplicate: true } });
    const parsed = recorder();
    await route({ method: 'POST', params: { tenant: T, workflow: 'wf_hook' }, headers: signed, body: { lead: {} } }, parsed.fastify);
    expect(parsed.out.status).toBe(400);
  });
});
