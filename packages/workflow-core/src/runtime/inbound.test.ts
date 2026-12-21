import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import { memoryInboundLimiter } from './inbound';
import { RateLimitError } from './errors';
import { createWebhookHandler, signWebhook } from './webhooks';
import type { WorkflowDefinition } from '../format/types';

describe('inbound rate limits (TRU-11)', () => {
  it('counts per tenant and kind in one-minute windows', async () => {
    let t = Date.parse('2026-03-02T10:00:10Z');
    const limit = memoryInboundLimiter({ perMinute: (r) => (r.kind === 'webhook' ? 2 : 0), now: () => t });
    expect(await limit({ tenantId: 'a', kind: 'webhook' })).toBe(true);
    expect(await limit({ tenantId: 'a', kind: 'webhook' })).toBe(true);
    expect(await limit({ tenantId: 'a', kind: 'webhook' })).toEqual({ allowed: false, retryAfterSeconds: 50 });
    expect(await limit({ tenantId: 'b', kind: 'webhook' })).toBe(true);
    expect(await limit({ tenantId: 'a', kind: 'event' })).toBe(true);
    t += 60_000;
    expect(await limit({ tenantId: 'a', kind: 'webhook' })).toBe(true);
  });

  const approval: WorkflowDefinition = {
    id: 'wf_ok',
    schemaVersion: 1,
    name: 'Approve',
    nodes: [
      { id: 'hook', type: 'trigger.webhook', settings: { path: '/in', auth: 'hmac', method: 'POST' } },
      { id: 'ok', type: 'approval.request', settings: { approver: 'a@b.c' } },
    ],
    edges: [{ id: 'e1', from: 'hook', to: 'ok' }],
  };

  it('refuses signed webhooks past the tenant’s limit with 429 and Retry-After, before anything is queued', async () => {
    const SECRET = 'whsec_' + btoa('a-very-secret-key-123');
    const credentials = { secret: async () => SECRET, connection: async () => undefined };
    const h = createTestRuntime({ credentials, inboundLimit: memoryInboundLimiter({ perMinute: (r) => (r.kind === 'webhook' ? 1 : 0), now: () => h.clock.now() }) });
    await h.runtime.activate(approval, { tenantId: 't1' });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock });
    const send = async (id: string) => {
      const ts = Math.floor(h.clock.now() / 1000);
      return handle({ tenantId: 't1', workflowId: 'wf_ok', method: 'POST', headers: { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': await signWebhook(SECRET, id, ts, '{}') }, body: '{}' });
    };
    expect((await send('m1')).status).toBe(202);
    const refused = await send('m2');
    expect(refused.status).toBe(429);
    expect(Number(refused.headers?.['Retry-After'])).toBeGreaterThan(0);
    expect(await h.runtime.usage('t1')).toMatchObject({ production: 1, test: 0 });
    expect((await h.queue.stats()).due).toBe(1);
  });

  it('counts requests that fail verification apart, so a flood of them can’t block signed deliveries (G-18)', async () => {
    const SECRET = 'whsec_' + btoa('a-very-secret-key-123');
    const credentials = { secret: async () => SECRET, connection: async () => undefined };
    const seen: string[] = [];
    const limit = memoryInboundLimiter({ perMinute: (r) => (r.kind === 'webhook' ? 2 : r.kind === 'webhook.unverified' ? 3 : 0), now: () => h.clock.now() });
    const h = createTestRuntime({ credentials, inboundLimit: (r) => (seen.push(r.kind), limit(r)) });
    await h.runtime.activate(approval, { tenantId: 't1' });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock });
    const signed = async (id: string) => {
      const ts = Math.floor(h.clock.now() / 1000);
      return handle({ tenantId: 't1', workflowId: 'wf_ok', method: 'POST', headers: { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': await signWebhook(SECRET, id, ts, '{}') }, body: '{}' });
    };
    const forged = (headers: Record<string, string> = {}) => handle({ tenantId: 't1', workflowId: 'wf_ok', method: 'POST', headers, body: '{}' });

    // Twenty unsigned or badly signed requests: refused, then throttled on their own count.
    const statuses: number[] = [];
    for (let i = 0; i < 20; i++) statuses.push((await forged(i % 2 ? { 'webhook-id': `x${i}`, 'webhook-timestamp': String(Math.floor(h.clock.now() / 1000)), 'webhook-signature': 'v1,AAAA' } : {})).status);
    expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
    expect(new Set(statuses.slice(3))).toEqual(new Set([429]));
    const throttled = await forged();
    expect(Number(throttled.headers?.['Retry-After'])).toBeGreaterThan(0);
    // A request to a workflow that isn't listening counts as a failure too.
    expect((await handle({ tenantId: 't1', workflowId: 'wf_none', method: 'POST', headers: {}, body: '{}' })).status).toBe(429);

    // Signed deliveries still get through, on the tenant's own limit.
    expect((await signed('m1')).status).toBe(202);
    expect((await signed('m2')).status).toBe(202);
    expect((await signed('m3')).status).toBe(429);
    expect(seen.filter((k) => k === 'webhook')).toHaveLength(3);
    expect(await h.runtime.usage('t1')).toMatchObject({ production: 2, test: 0 });

    // A new window lets failures be answered as failures again.
    h.clock.advance(60_000);
    expect((await forged()).status).toBe(401);
  });

  it('counts bad tokens apart too (G-18)', async () => {
    const credentials = { secret: async () => 'tok_a-long-shared-token', connection: async () => undefined };
    const h = createTestRuntime({ credentials, inboundLimit: memoryInboundLimiter({ perMinute: 1, now: () => h.clock.now() }) });
    await h.runtime.activate({ ...approval, nodes: [{ ...approval.nodes[0], settings: { path: '/in', auth: 'token', method: 'POST' } }, approval.nodes[1]] }, { tenantId: 't1' });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock });
    const send = (token: string) => handle({ tenantId: 't1', workflowId: 'wf_ok', method: 'POST', headers: { 'x-webhook-token': token }, body: '{}' });
    expect((await send('wrong')).status).toBe(401);
    expect((await send('wrong')).status).toBe(429);
    expect((await send('tok_a-long-shared-token')).status).toBe(202);
  });

  it('refuses resume tokens, decisions and app events past the tenant’s limit, changing nothing', async () => {
    const h = createTestRuntime({ inboundLimit: (r) => (r.kind === 'resume' || r.kind === 'event' ? { allowed: false, retryAfterSeconds: 30 } : true) });
    const r = await h.runtime.start({ ...approval, nodes: [{ id: 'hook', type: 'trigger.manual', settings: {} }, approval.nodes[1]] }, {}, { tenantId: 't1' });
    await h.runtime.drain();
    const token = h.tokenFor('ok');
    await expect(h.runtime.resumeWait(token, { decision: 'approved' })).rejects.toBeInstanceOf(RateLimitError);
    await expect(h.runtime.decide('t1', r.id, 'approved')).rejects.toMatchObject({ code: 'rate.limited', retryAfterSeconds: 30 });
    await expect(h.runtime.emit('deal.won', {}, { tenantId: 't1' })).rejects.toBeInstanceOf(RateLimitError);
    expect((await h.runtime.get('t1', r.id))!.status).toBe('waiting');
  });
});
