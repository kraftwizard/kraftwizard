/**
 * Operating the runtime, row by row: pausing a whole workflow or tenant
 * (RUN-16), a clear error for an expired link (RUN-26), an event for every
 * limit (RUN-37), metrics per tenant (OBS-05), retention per tenant
 * (OBS-07), and the steps a connection needing re-auth affects (TEN-04).
 */
import { describe, expect, it } from 'vitest';
import { createTestRuntime, fakeCredentials } from '../testing';
import { connectionUses } from '../format/connections';
import { TokenError } from './errors';
import { DEFAULT_LIMITS } from './limits';
import type { RunEvent } from './types';
import type { WorkflowDefinition, WorkflowNode } from '../format/types';

const T = 'tenant_a';
function wf(nodes: Array<Partial<WorkflowNode> & { id: string; type: string }>, extra: Partial<WorkflowDefinition> = {}): WorkflowDefinition {
  const ns = nodes.map((n) => ({ settings: {}, ...n })) as WorkflowNode[];
  return { id: 'wf_test', schemaVersion: 1, version: 1, name: 'Test', nodes: ns, edges: ns.slice(1).map((n, i) => ({ id: `e${i + 1}`, from: ns[i].id, to: n.id })), ...extra };
}
const manual = { id: 'start', type: 'trigger.manual' };
const set = (id: string, value = id) => ({ id, type: 'util.set', settings: { name: id, value } });
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('pausing a whole workflow or tenant (RUN-16)', () => {
  it('holds every run of a paused workflow at its next step, then continues each from its saved state', async () => {
    const off = new Set<string>();
    const h = createTestRuntime({ paused: (tenantId, workflowId) => off.has(tenantId) || off.has(`${tenantId}/${workflowId}`) });
    const d = wf([manual, set('a'), { id: 'wait', type: 'logic.delay', settings: { amount: 1, unit: 'hours' } }, set('b')], { id: 'wf_slow' });
    const other = wf([manual, set('x')], { id: 'wf_other' });
    const waiting = await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.drain();
    expect((await h.runtime.get(T, waiting.id))!.status).toBe('waiting');
    // The incident: the workflow is switched off. A run started now queues and holds.
    off.add(`${T}/wf_slow`);
    const queued = await h.runtime.start(d, {}, { tenantId: T });
    const elsewhere = await h.runtime.start(other, {}, { tenantId: T });
    await h.settle();
    const held = (await h.runtime.get(T, queued.id))!;
    // The record says the switch held it, so a run list needn't read its events.
    expect(held).toMatchObject({ status: 'paused', held: true, steps: {} });
    // The waiting run's delay ended while paused: its wait is over, and it holds before going on.
    const w = (await h.runtime.get(T, waiting.id))!;
    expect(w.status).toBe('paused');
    expect(w.waiting).toBeUndefined();
    expect(w.steps.b).toBeUndefined();
    expect((await h.runtime.events(T, queued.id)).find((e) => e.type === 'run.paused')?.data).toEqual({ by: 'switch' });
    // Other workflows go on.
    expect((await h.runtime.get(T, elsewhere.id))!.status).toBe('succeeded');
    // Resuming while it is still off leaves them held; after, each continues where it was.
    expect(await h.runtime.resumeHeld(T, { workflowId: 'wf_slow' })).toBe(0);
    off.delete(`${T}/wf_slow`);
    // A run paused by hand stays paused.
    const byHand = await h.runtime.start(other, {}, { tenantId: T });
    await h.runtime.pause(T, byHand.id);
    expect(await h.runtime.resumeHeld(T)).toBe(2);
    await h.settle();
    for (const id of [queued.id, waiting.id]) {
      const run = (await h.runtime.get(T, id))!;
      expect(run.status).toBe('succeeded');
      expect(run.held).toBeUndefined();
      expect(Object.values(run.steps).every((s) => s.attempts.length === 1)).toBe(true);
    }
    expect((await h.runtime.events(T, queued.id)).map((e) => e.type)).toContain('run.started');
    expect((await h.runtime.get(T, byHand.id))!.status).toBe('paused');
    expect((await h.runtime.get(T, byHand.id))!.held).toBeUndefined();
  });

  it('pauses a whole tenant, and its schedule ticks follow the missed-schedule policy (RUN-20)', async () => {
    const off = new Set<string>();
    const h = createTestRuntime({ paused: (tenantId) => off.has(tenantId) });
    const daily = wf([{ id: 'tick', type: 'trigger.schedule', settings: { cron: '0 9 * * *', timezone: 'UTC' } }, set('x')], { id: 'wf_daily' });
    h.clock.set('2026-01-05T08:00:00Z');
    await h.runtime.activate(daily, { tenantId: T, missed: 'all' });
    await h.runtime.activate(daily, { tenantId: 'tenant_b', missed: 'all' });
    const missed: RunEvent[] = [];
    h.runtime.on('schedule.missed', (e) => missed.push(e));
    off.add(T);
    // Ticks due on the 5th, 6th and 7th while the tenant is paused: none starts for it.
    h.clock.set('2026-01-07T10:00:00Z');
    await h.runtime.runSchedules();
    expect((await h.runtime.usage(T)).production).toBe(0);
    expect((await h.runtime.usage('tenant_b')).production).toBe(3);
    // Resumed: "all" starts every tick missed during the pause, once the tick's claim has lapsed.
    off.delete(T);
    h.clock.advance(60_000);
    await h.runtime.runSchedules();
    await tick();
    expect((await h.runtime.usage(T)).production).toBe(3);
    expect(missed).toEqual([]);
  });
});

describe('resume tokens (RUN-26)', () => {
  const d = wf([manual, { id: 'ok', type: 'approval.request', settings: { approver: 'boss@x.io', timeout: 24 } }]);

  it('tells an expired link from a used one, after the request has expired', async () => {
    const h = createTestRuntime();
    await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    const token = h.tokenFor('ok');
    const err = (await h.runtime.resumeWait(token, { decision: 'approved' }).catch((e: unknown) => e)) as TokenError;
    expect(err).toBeInstanceOf(TokenError);
    expect(err.code).toBe('token.expired');
    expect(err.message).toMatch(/expired on 2026-01-06 09:00 UTC/);
    // A used link says so; a forged one can't claim anything else.
    const h2 = createTestRuntime();
    await h2.runtime.start(d, {}, { tenantId: T });
    await h2.runtime.drain();
    const live = h2.tokenFor('ok');
    await h2.runtime.resumeWait(live, { decision: 'approved' });
    await expect(h2.runtime.resumeWait(live, { decision: 'approved' })).rejects.toMatchObject({ code: 'token.invalid', message: expect.stringMatching(/already been used/) });
    await expect(h2.runtime.resumeWait('kwt_nonsense', {})).rejects.toMatchObject({ code: 'token.invalid' });
  });
});

describe('execution limits (RUN-37)', () => {
  it('records a limit.reached event, with the limit, wherever a run reaches one', async () => {
    const h = createTestRuntime({ limits: (tenantId) => (tenantId === 'small' ? { stepsPerRun: 2 } : {}) });
    const seen: RunEvent[] = [];
    h.runtime.on('limit.reached', (e) => seen.push(e));
    const long = wf([manual, set('a'), set('b'), set('c')]);
    const small = await h.runtime.start(long, {}, { tenantId: 'small' });
    const big = await h.runtime.start(long, {}, { tenantId: T });
    const wait = await h.runtime.start(wf([manual, { id: 'pause', type: 'logic.delay', settings: { amount: 40, unit: 'days' } }]), {}, { tenantId: T });
    await h.settle();
    await tick();
    expect((await h.runtime.get(T, big.id))!.status).toBe('succeeded');
    expect(seen.map((e) => [e.runId, e.nodeId, e.data])).toEqual(
      expect.arrayContaining([
        [small.id, 'c', { limit: 'limit.steps' }],
        [wait.id, 'pause', { limit: 'limit.wait' }],
      ])
    );
    expect(seen).toHaveLength(2);
    expect((await h.runtime.events('small', small.id)).filter((e) => e.type === 'limit.reached')).toHaveLength(1);
  });

  it('keeps the documented defaults', () => {
    expect(DEFAULT_LIMITS).toMatchObject({
      payloadBytes: 1_000_000,
      inlineOutputBytes: 256 * 1024,
      stepsPerRun: 500,
      loopItems: 1000,
      activeSeconds: 900,
      waitSeconds: 30 * 86_400,
      httpTimeoutSeconds: 30,
      httpMaxTimeoutSeconds: 300,
      webhookToleranceSeconds: 300,
      retries: 3,
    });
  });
});

describe('metrics per tenant (OBS-05)', () => {
  it('reports queue depth and lag for each tenant', async () => {
    const gauges: Array<[string, number, Record<string, string> | undefined]> = [];
    const h = createTestRuntime({ metrics: { counter() {}, histogram() {}, gauge: (n, v, a) => void gauges.push([n, v, a]) } });
    const d = wf([manual, set('a')]);
    await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.start(d, {}, { tenantId: 'tenant_b' });
    h.clock.advance(5000);
    await h.runtime.observe();
    expect(gauges).toEqual(
      expect.arrayContaining([
        ['kw.queue.tenant_due', 2, { tenant: T }],
        ['kw.queue.tenant_due', 1, { tenant: 'tenant_b' }],
        ['kw.queue.tenant_lag_ms', 5000, { tenant: T }],
        ['kw.runs.open', 3, { status: 'queued' }],
      ])
    );
  });
});

describe('retention per tenant (OBS-07)', () => {
  it('prunes each tenant’s finished runs by its own retention, stored payloads included, never waiting ones', async () => {
    const h = createTestRuntime({ limits: { inlineOutputBytes: 100 } });
    const big = wf([manual, { id: 'blob', type: 'util.transform', settings: { mapping: `text: ${'x'.repeat(500)}` } }]);
    const waits = wf([manual, { id: 'wait', type: 'logic.delay', settings: { amount: 20, unit: 'days' } }]);
    const old: Record<string, string> = {};
    for (const t of ['free', 'pro']) {
      old[t] = (await h.runtime.start(big, {}, { tenantId: t })).id;
      await h.runtime.start(waits, {}, { tenantId: t });
    }
    await h.runtime.drain();
    const ref = (await h.runtime.get('free', old.free))!.steps.blob.outputRef!;
    expect(await h.storage.getBlob('free', ref)).not.toBeNull();
    // Ten days later: free keeps a week, pro a month.
    h.clock.advance(10 * 86_400_000);
    const retention = (t: string) => (t === 'free' ? 7 : 30) * 86_400_000;
    expect(await h.runtime.pruneRuns({ tenantId: ['free', 'pro'], olderThan: retention })).toBe(1);
    expect(await h.runtime.get('free', old.free)).toBeNull();
    expect(await h.storage.getBlob('free', ref)).toBeNull();
    expect(await h.runtime.get('pro', old.pro)).not.toBeNull();
    // The waiting runs, older still, are untouched.
    expect((await h.runtime.list('free', { status: 'waiting' })).items).toHaveLength(1);
    await expect(h.runtime.pruneRuns({ olderThan: retention })).rejects.toThrow(/tenant/);
  });
});

describe('a connection that needs re-auth (TEN-04)', () => {
  it('flags the connection through the adapter and an event, and names every step that uses it', async () => {
    const credentials = fakeCredentials({ connections: { [T]: [{ id: 'conn_crm', type: 'http', auth: { kind: 'bearer', token: 'revoked' } }] } });
    const d = wf([
      manual,
      { id: 'lookup', type: 'http.request', settings: { url: 'https://crm.example/a', auth: 'connection', connection: 'conn_crm' } },
      { id: 'update', type: 'http.request', settings: { url: 'https://crm.example/b', auth: 'connection', connection: 'conn_crm' } },
      { id: 'post', type: 'slack.message', settings: { connection: 'conn_slack', channel: '#x', message: 'hi' } },
    ]);
    const h = createTestRuntime({
      credentials,
      handlers: {
        'http.request': async (ctx) => {
          await ctx.needsReauth(String(ctx.settings.connection), '401 Unauthorized');
          throw Object.assign(new Error('401'), { code: 'http.401', retryable: false });
        },
      },
    });
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    expect(credentials.reauth).toEqual([{ tenantId: T, connectionId: 'conn_crm', reason: '401 Unauthorized' }]);
    expect((await h.runtime.events(T, r.id)).find((e) => e.type === 'connection.needsReauth')).toMatchObject({ nodeId: 'lookup', data: { connectionId: 'conn_crm' } });
    // What the editor and inspector flag: each step that uses it, failed or not yet run.
    expect(connectionUses(d).filter((u) => u.connectionId === 'conn_crm').map((u) => u.nodeId)).toEqual(['lookup', 'update']);
    expect(connectionUses(d)).toContainEqual({ nodeId: 'post', field: 'connection', connectionId: 'conn_slack', type: 'slack' });
  });
});
