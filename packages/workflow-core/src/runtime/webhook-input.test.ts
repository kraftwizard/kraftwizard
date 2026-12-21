/** A webhook run's input (G-35): the request's credentials are never stored. */
import { describe, expect, it } from 'vitest';
import { createTestRuntime, fakeCredentials } from '../testing';
import { createWebhookHandler, signWebhook } from './webhooks';
import type { WorkflowDefinition } from '../format/types';

const T = 'tenant_a';
const SECRET = 'whsec_' + btoa('a-very-secret-key-123');
const hook = (auth: string): WorkflowDefinition => ({
  id: 'wf_hook',
  schemaVersion: 1,
  name: 'Hook',
  nodes: [
    { id: 'hook', type: 'trigger.webhook', settings: { path: '/in', auth, method: 'POST' } },
    { id: 'v', type: 'util.set', settings: { name: 'x', value: '{{hook.body.ok}}' } },
  ],
  edges: [{ id: 'e1', from: 'hook', to: 'v' }],
});

const CREDENTIALS = {
  cookie: 'session=s3cr3t-session',
  authorization: 'Bearer tok_123456',
  'proxy-authorization': 'Basic cHJveHk6cHc=',
  'x-api-key': 'key_abcdef',
  'X-Webhook-Token': 'tok_123456',
  'x-hub-signature-256': 'sha256=deadbeef',
  'stripe-signature': 't=1,v1=deadbeef',
  'x-slack-signature': 'v0=deadbeef',
  'x-gitlab-token': 'glt-secret',
  'x-auth-token': 'auth-secret',
  'x-csrf-token': 'csrf-secret',
  'x-amz-security-token': 'amz-secret',
};

async function deliver(auth: string, headers: Record<string, string>, secrets: Record<string, string>) {
  const credentials = fakeCredentials({ secrets: { [T]: secrets } });
  const h = createTestRuntime({ credentials });
  await h.runtime.activate(hook(auth), { tenantId: T });
  const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock });
  const res = await handle({ tenantId: T, workflowId: 'wf_hook', method: 'POST', headers, body: '{"ok":true}' });
  expect(res.status).toBe(202);
  await h.settle();
  return (await h.runtime.get(T, res.body.runId!))!;
}

describe('webhook run input (G-35)', () => {
  it('drops cookies, authorization, API keys and signature headers, and keeps the rest', async () => {
    const run = await deliver('token', { 'content-type': 'application/json', 'user-agent': 'Sender/1', 'x-request-id': 'req_1', ...CREDENTIALS }, { 'webhook:wf_hook': 'tok_123456' });
    const input = run.input as { headers: Record<string, string> };
    expect(input.headers).toEqual({ 'content-type': 'application/json', 'user-agent': 'Sender/1', 'x-request-id': 'req_1' });
    for (const v of Object.values(CREDENTIALS)) expect(JSON.stringify(run)).not.toContain(v);
  });

  it('drops them from a Headers object, and the signature once verified', async () => {
    const credentials = fakeCredentials({ secrets: { [T]: { 'webhook:wf_hook': SECRET } } });
    const h = createTestRuntime({ credentials });
    await h.runtime.activate(hook('hmac'), { tenantId: T });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock });
    const ts = Math.floor(h.clock.now() / 1000);
    const body = '{"ok":true}';
    const headers = new Headers({ 'content-type': 'application/json', 'webhook-id': 'msg_1', 'webhook-timestamp': String(ts), 'webhook-signature': await signWebhook(SECRET, 'msg_1', ts, body), Cookie: 'session=s3cr3t-session', 'X-API-Key': 'key_abcdef' });
    const res = await handle({ tenantId: T, workflowId: 'wf_hook', method: 'POST', headers, body });
    expect(res.status).toBe(202);
    await h.settle();
    const input = (await h.runtime.get(T, res.body.runId!))!.input as { headers: Record<string, string>; deliveryId: string };
    expect(Object.keys(input.headers).sort()).toEqual(['content-type', 'webhook-id', 'webhook-timestamp']);
    expect(input.deliveryId).toBe('msg_1');
  });
});
