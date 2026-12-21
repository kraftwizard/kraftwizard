/**
 * The adapter conformance suite: what any storage or queue adapter
 * must do. The in-memory and Postgres adapters both pass it; a host writing
 * its own runs it with its test framework:
 *
 *   import { describe, it, expect } from 'vitest';
 *   describeStorageConformance('my storage', (clock) => createMyStorage(clock), { describe, it, expect });
 */
import type { Clock } from '../runtime/memory';
import { createRuntime, type RuntimeOptions } from '../runtime/engine';
import type { CreateRunHook, CreatedRun, QueueAdapter, RunEvent, RunRecord, RunState, StepContext, StorageAdapter } from '../runtime/types';
import type { WorkflowDefinition } from '../format/types';

interface Matchers {
  toBe(value: unknown): void;
  toEqual(value: unknown): void;
  toBeNull(): void;
  toHaveLength(length: number): void;
  toBeGreaterThan(n: number): void;
  toBeLessThanOrEqual(n: number): void;
  toContain(value: unknown): void;
  not: { toBe(value: unknown): void; toContain(value: unknown): void; toBeNull(): void };
}

/** The test functions of vitest, jest or node:test-with-expect. */
export interface ConformanceTest {
  describe(name: string, fn: () => void): void;
  it(name: string, fn: () => Promise<void>): void;
  expect(value: unknown): Matchers;
}

class TestClock implements Clock {
  t = Date.parse('2026-03-02T10:00:00Z');
  now() {
    return this.t;
  }
}

const def = (id = 'wf_a'): WorkflowDefinition => ({
  id,
  schemaVersion: 1,
  name: 'A',
  nodes: [{ id: 'evt', type: 'trigger.event', settings: { event: 'deal.won' } }],
  edges: [],
});

let n = 0;
function run(tenantId: string, over: Partial<RunRecord> = {}): RunRecord {
  n++;
  return {
    id: `run_conf_${n}_${Math.random().toString(36).slice(2, 8)}`,
    tenantId,
    workflowId: 'wf_a',
    version: 1,
    definitionHash: 'sha256:0000',
    schemaVersion: 1,
    mode: 'production',
    status: 'queued',
    input: { n },
    trigger: { nodeId: 'evt', type: 'trigger.event' },
    queuedAt: new Date(Date.parse('2026-03-02T10:00:00Z') + n * 1000).toISOString(),
    activeMs: 0,
    steps: {},
    ...over,
  };
}
const state = (): RunState => ({ next: null, data: {}, vars: {}, loops: [], executed: 0, attempt: 0 });
const evt = (r: RunRecord, type: RunEvent['type'] = 'run.queued'): RunEvent => ({
  schema: 'kw.run-event/1',
  id: `evt_${Math.random().toString(36).slice(2)}`,
  type,
  at: r.queuedAt,
  tenantId: r.tenantId,
  runId: r.id,
  workflowId: r.workflowId,
  version: r.version,
});

/**
 * Registers the storage conformance tests for an adapter, built fresh
 * for each test with the clock it must use.
 */
export function describeStorageConformance(name: string, create: (clock: Clock) => Promise<StorageAdapter> | StorageAdapter, t: ConformanceTest): void {
  const { describe, it, expect } = t;
  const setup = async () => {
    const clock = new TestClock();
    return { clock, s: await create(clock) };
  };

  describe(`${name}: storage conformance`, () => {
    it('stores definitions by hash, idempotently and per tenant', async () => {
      const { s } = await setup();
      await s.putDefinition('t1', 'sha256:1', def());
      await s.putDefinition('t1', 'sha256:1', def('wf_other'));
      expect(((await s.getDefinition('t1', 'sha256:1')) as WorkflowDefinition).id).toBe('wf_a');
      expect(await s.getDefinition('t2', 'sha256:1')).toBeNull();
    });

    it('creates and reads runs, scoped to their tenant', async () => {
      const { s } = await setup();
      const r = run('t1');
      expect((await s.createRun(r, state(), [evt(r)], 1000)).created).toBe(true);
      const got = await s.getRun('t1', r.id);
      expect(got!.run.input).toEqual(r.input);
      expect(got!.rev).toBe(1);
      expect(await s.getRun('t2', r.id)).toBeNull();
      expect((await s.listRuns('t2', {}, { limit: 10 })).items).toHaveLength(0);
      expect(await s.listEvents('t2', r.id)).toHaveLength(0);
    });

    it('returns the first run for a repeated idempotency key within the window', async () => {
      const { s, clock } = await setup();
      // Queued now, by the test's clock: run()'s own times move on with every run made in this process.
      const now = new Date(clock.t).toISOString();
      const a = run('t1', { idempotencyKey: 'delivery-1', queuedAt: now });
      const b = run('t1', { idempotencyKey: 'delivery-1', queuedAt: now });
      await s.createRun(a, state(), [], 60_000);
      const again = await s.createRun(b, state(), [], 60_000);
      expect(again.created).toBe(false);
      expect(again.run.id).toBe(a.id);
      const other = await s.createRun(run('t2', { idempotencyKey: 'delivery-1', queuedAt: now }), state(), [], 60_000);
      expect(other.created).toBe(true);
      clock.t += 120_000;
      const later = await s.createRun(run('t1', { idempotencyKey: 'delivery-1', queuedAt: new Date(clock.t).toISOString() }), state(), [], 60_000);
      expect(later.created).toBe(true);
    });

    it('saves only when the revision still matches (exactly-once resume)', async () => {
      const { s } = await setup();
      const r = run('t1');
      await s.createRun(r, state(), [], 0);
      const a = (await s.getRun('t1', r.id))!;
      const b = (await s.getRun('t1', r.id))!;
      a.run.status = 'running';
      expect(await s.saveRun(a, [evt(a.run, 'run.started')])).toBe(true);
      b.run.status = 'cancelled';
      expect(await s.saveRun(b, [evt(b.run, 'run.cancelled')])).toBe(false);
      const now = (await s.getRun('t1', r.id))!;
      expect(now.run.status).toBe('running');
      expect(now.rev).toBe(2);
      expect((await s.listEvents('t1', r.id)).map((e) => e.type)).toEqual(['run.started']);
    });

    it('lists runs newest first, filtered and paged', async () => {
      const { s } = await setup();
      const ids: string[] = [];
      for (let i = 0; i < 5; i++) {
        const r = run('t1', { status: i % 2 ? 'failed' : 'succeeded', mode: i === 4 ? 'test' : 'production', ...(i === 0 ? { trigger: { nodeId: 'hook', type: 'trigger.webhook' } } : {}) });
        ids.push(r.id);
        await s.createRun(r, state(), [], 0);
      }
      const page1 = await s.listRuns('t1', {}, { limit: 2 });
      expect(page1.items.map((r) => r.id)).toEqual([ids[4], ids[3]]);
      const page2 = await s.listRuns('t1', {}, { limit: 2, cursor: page1.cursor });
      expect(page2.items.map((r) => r.id)).toEqual([ids[2], ids[1]]);
      expect((await s.listRuns('t1', { status: 'failed' }, { limit: 10 })).items).toHaveLength(2);
      expect(await s.countRuns('t1', { mode: 'test' })).toBe(1);
      expect(await s.countRuns('t1', { status: ['failed', 'succeeded'], mode: 'production' })).toBe(4);
      expect((await s.listRuns('t1', { trigger: 'trigger.webhook' }, { limit: 10 })).items.map((r) => r.id)).toEqual([ids[0]]);
    });

    it('finds waits by event type and by token hash', async () => {
      const { s } = await setup();
      const r = run('t1', {
        status: 'waiting',
        waiting: { id: 'w1', nodeId: 'x', kind: 'event', since: '2026-03-02T10:00:00Z', event: { type: 'invoice.paid', matchKey: 'id', matchValue: '7' } },
      });
      const a = run('t1', { status: 'waiting', waiting: { id: 'w2', nodeId: 'y', kind: 'approval', since: '2026-03-02T10:00:00Z', tokenHashes: ['h1'] } });
      await s.createRun(r, state(), [], 0);
      await s.createRun(a, state(), [], 0);
      expect((await s.findEventWaits('t1', 'invoice.paid')).map((w) => w.runId)).toEqual([r.id]);
      expect(await s.findEventWaits('t2', 'invoice.paid')).toHaveLength(0);
      expect(await s.findTokenWait('h1')).toEqual({ tenantId: 't1', runId: a.id });
      expect(await s.findTokenWait('nope')).toBeNull();
      // With the payload, at least the waits it matches, and never one for another value of the key (G-29).
      const other = run('t1', { status: 'waiting', waiting: { id: 'w3', nodeId: 'x', kind: 'event', since: '2026-03-02T10:00:00Z', event: { type: 'invoice.paid', matchKey: 'id', matchValue: '8' } } });
      await s.createRun(other, state(), [], 0);
      expect((await s.findEventWaits('t1', 'invoice.paid', { id: 7, amount: 10 })).map((w) => w.runId)).toContain(r.id);
      expect((await s.findEventWaits('t1', 'invoice.paid', { id: '8' })).map((w) => w.runId)).toContain(other.id);
      expect((await s.findEventWaits('t1', 'invoice.paid')).map((w) => w.runId).sort()).toEqual([r.id, other.id].sort());
    });

    it('counts with bump, starting again after the time to live, when it supports it', async () => {
      const { s, clock } = await setup();
      if (!s.bump) return;
      expect(await s.bump('t1\u0001k', 1, 1000)).toBe(1);
      expect(await s.bump('t1\u0001k', 2, 1000)).toBe(3);
      expect(await s.bump('t1\u0001k', 0, 1000)).toBe(3);
      expect(await s.bump('t1\u0001other', 1, 1000)).toBe(1);
      clock.t += 1001;
      expect(await s.bump('t1\u0001k', 1, 1000)).toBe(1);
    });

    it('finds parallel branches’ waits in run.waits while the run runs, when it declares multipleWaits', async () => {
      const { s } = await setup();
      if (!s.multipleWaits) return;
      const since = '2026-03-02T10:00:00Z';
      const r = run('t1', {
        status: 'running',
        waits: [
          { id: 'w1', nodeId: 'x', kind: 'event', since, event: { type: 'invoice.paid', matchKey: 'id', matchValue: '7' } },
          { id: 'w2', nodeId: 'y', kind: 'approval', since, tokenHashes: ['hA'] },
          { id: 'w3', nodeId: 'z', kind: 'approval', since, tokenHashes: ['hB'] },
        ],
      });
      await s.createRun(r, state(), [], 0);
      expect(await s.findEventWaits('t1', 'invoice.paid')).toEqual([{ runId: r.id, wait: r.waits![0] }]);
      expect(await s.findTokenWait('hB')).toEqual({ tenantId: 't1', runId: r.id });
      const stored = (await s.getRun('t1', r.id))!;
      stored.run.waits = [r.waits![1]];
      expect(await s.saveRun(stored, [])).toBe(true);
      expect(await s.findEventWaits('t1', 'invoice.paid')).toEqual([]);
      expect(await s.findTokenWait('hB')).toBeNull();
      expect(await s.findTokenWait('hA')).toEqual({ tenantId: 't1', runId: r.id });
    });

    it('stores blobs per tenant', async () => {
      const { s } = await setup();
      const ref = await s.putBlob('t1', 'run_x', '{"big":true}');
      expect(await s.getBlob('t1', ref)).toBe('{"big":true}');
      expect(await s.getBlob('t2', ref)).toBeNull();
    });

    it('exports a tenant’s data as JSON, and deletes it leaving nothing behind, when it supports both', async () => {
      const { s } = await setup();
      if (!s.exportTenant || !s.deleteTenant) return;
      const seed = async (tenantId: string) => {
        await s.putDefinition(tenantId, 'sha256:aaaa', def());
        await s.setActivation({ tenantId, workflowId: 'wf_a', definitionHash: 'sha256:aaaa', version: 1, activatedAt: '2026-03-02T10:00:00.000Z' });
        await s.putSchedule({ tenantId, workflowId: 'wf_a', definitionHash: 'sha256:aaaa', cron: '0 9 * * *', timezone: 'UTC', missed: 'once', nextAt: '2026-03-03T09:00:00.000Z' });
        const r = run(tenantId, { status: 'waiting', waiting: { id: 'w1', nodeId: 'evt', kind: 'approval', since: '2026-03-02T10:00:00.000Z', tokenHashes: [`hash_${tenantId}`] } });
        await s.createRun(r, state(), [evt(r)], 0);
        const ref = await s.putBlob(tenantId, r.id, '{"big":true}');
        return { r, ref };
      };
      const one = await seed('t1');
      await seed('t2');

      const out = JSON.parse(JSON.stringify(await s.exportTenant('t1')));
      expect(out.definitions).toEqual([{ hash: 'sha256:aaaa', definition: def() }]);
      expect(out.activations).toHaveLength(1);
      expect(out.schedules).toHaveLength(1);
      expect(out.runs).toHaveLength(1);
      expect(out.runs[0].run.id).toBe(one.r.id);
      expect(out.runs[0].events).toHaveLength(1);
      expect(out.runs[0].blobs).toEqual({ [one.ref]: '{"big":true}' });

      await s.deleteTenant('t1');
      const left = await s.exportTenant('t1');
      expect([left.definitions.length, left.activations.length, left.schedules.length, left.runs.length]).toEqual([0, 0, 0, 0]);
      expect(await s.getBlob('t1', one.ref)).toBeNull();
      expect(await s.findTokenWait('hash_t1')).toBeNull();
      expect(await s.getDefinition('t1', 'sha256:aaaa')).toBeNull();
      // The other tenant is untouched.
      const other = await s.exportTenant('t2');
      expect([other.definitions.length, other.activations.length, other.schedules.length, other.runs.length]).toEqual([1, 1, 1, 1]);
      expect(await s.findTokenWait('hash_t2')).not.toBeNull();
    });

    it('deletes one blob, only for its tenant, when it supports deleteBlob', async () => {
      const { s } = await setup();
      if (!s.deleteBlob) return;
      const ref = await s.putBlob('t1', 'run_x', 'a');
      await s.deleteBlob('t2', ref);
      expect(await s.getBlob('t1', ref)).toBe('a');
      await s.deleteBlob('t1', ref);
      expect(await s.getBlob('t1', ref)).toBeNull();
    });

    it('deletes finished runs, their events and blobs, but not waiting ones unless asked', async () => {
      const { s } = await setup();
      const done = run('t1', { status: 'succeeded' });
      const waiting = run('t1', { status: 'waiting' });
      await s.createRun(done, state(), [evt(done)], 0);
      await s.createRun(waiting, state(), [], 0);
      const ref = await s.putBlob('t1', done.id, 'x');
      expect(await s.deleteRuns('t1', {})).toBe(1);
      expect(await s.getRun('t1', done.id)).toBeNull();
      expect(await s.listEvents('t1', done.id)).toHaveLength(0);
      expect(await s.getBlob('t1', ref)).toBeNull();
      expect(await s.getRun('t1', waiting.id)).not.toBeNull();
      expect(await s.deleteRuns('t1', { status: 'waiting' })).toBe(1);
    });

    it('keeps activations and finds event listeners', async () => {
      const { s } = await setup();
      await s.putDefinition('t1', 'sha256:a', def());
      await s.setActivation({ tenantId: 't1', workflowId: 'wf_a', definitionHash: 'sha256:a', version: 3, activatedAt: '2026-03-02T10:00:00Z' });
      expect((await s.getActivation('t1', 'wf_a'))!.version).toBe(3);
      expect((await s.findEventListeners('t1', 'deal.won')).map((a) => a.workflowId)).toEqual(['wf_a']);
      expect(await s.findEventListeners('t1', 'other')).toHaveLength(0);
      expect(await s.findEventListeners('t2', 'deal.won')).toHaveLength(0);
      await s.setActivation({ tenantId: 't1', workflowId: 'wf_a', definitionHash: null });
      expect(await s.getActivation('t1', 'wf_a')).toBeNull();
    });

    it('finds a custom trigger’s listeners by the event its activation records', async () => {
      const { s } = await setup();
      const custom = { ...def(), id: 'wf_c', nodes: [{ id: 'won', type: 'orbit.dealWon', settings: {} }] } as WorkflowDefinition;
      await s.putDefinition('t1', 'sha256:c', custom);
      await s.setActivation({ tenantId: 't1', workflowId: 'wf_c', definitionHash: 'sha256:c', version: 1, activatedAt: '2026-03-02T10:00:00Z', event: 'orbit.dealWon' });
      expect((await s.findEventListeners('t1', 'orbit.dealWon')).map((a) => [a.workflowId, a.event])).toEqual([['wf_c', 'orbit.dealWon']]);
      expect(await s.findEventListeners('t2', 'orbit.dealWon')).toHaveLength(0);
    });

    it('moves a schedule forward once, however many workers try', async () => {
      const { s } = await setup();
      await s.putSchedule({ tenantId: 't1', workflowId: 'wf_a', definitionHash: 'sha256:a', cron: '* * * * *', timezone: 'UTC', missed: 'once', nextAt: '2026-03-02T10:00:00.000Z' });
      expect(await s.dueSchedules('2026-03-02T09:59:00.000Z', 10)).toHaveLength(0);
      expect(await s.dueSchedules('2026-03-02T10:00:00.000Z', 10)).toHaveLength(1);
      expect(await s.advanceSchedule('t1', 'wf_a', '2026-03-02T10:00:00.000Z', '2026-03-02T10:01:00.000Z')).toBe(true);
      expect(await s.advanceSchedule('t1', 'wf_a', '2026-03-02T10:00:00.000Z', '2026-03-02T10:01:00.000Z')).toBe(false);
      await s.deleteSchedule('t1', 'wf_a');
      expect(await s.dueSchedules('2027-01-01T00:00:00.000Z', 10)).toHaveLength(0);
    });

    it('queues a save’s jobs and acks its job in the same write, and none when the save loses, when it has an outbox', async () => {
      const { s } = await setup();
      const q = s.outbox;
      if (!q) return;
      const r = run('t1');
      await s.createRun(r, state(), [], 0, { enqueue: [{ job: { kind: 'advance', tenantId: 't1', runId: r.id } }] });
      const [first] = await q.dequeue({ limit: 5, leaseMs: 60_000 });
      expect(first.runId).toBe(r.id);
      const a = (await s.getRun('t1', r.id))!;
      const b = (await s.getRun('t1', r.id))!;
      expect(await s.saveRun(a, [], { enqueue: [{ job: { kind: 'wake', tenantId: 't1', runId: r.id, waitId: 'w1' } }], ack: first })).toBe(true);
      // The losing save writes no job and acks nothing.
      expect(await s.saveRun(b, [], { enqueue: [{ job: { kind: 'advance', tenantId: 't1', runId: r.id } }] })).toBe(false);
      const st = await q.stats();
      expect(st.leased).toBe(0);
      expect(st.due).toBe(1);
      expect((await q.dequeue({ limit: 5, leaseMs: 60_000 })).map((j) => j.kind)).toEqual(['wake']);
    });

    it('finds runs that may have lost their job — quiet queued or running ones, and waits past their time — when it supports stuckRuns', async () => {
      const { s, clock } = await setup();
      if (!s.stuckRuns) return;
      const quiet = run('t1', { status: 'running' });
      const waiting = run('t2', { status: 'waiting', waiting: { id: 'w1', nodeId: 'd', kind: 'delay', since: '2026-03-02T10:00:00.000Z', resumeAt: '2026-03-02T10:01:00.000Z' } });
      const done = run('t1', { status: 'succeeded' });
      for (const r of [quiet, waiting, done]) await s.createRun(r, state(), [], 0);
      const at = (ms: number) => new Date(clock.t + ms).toISOString();
      expect(await s.stuckRuns({ quietBefore: at(-1000), limit: 10 })).toEqual([]);
      clock.t += 5 * 60_000;
      const found = await s.stuckRuns({ quietBefore: at(-60_000), limit: 10 });
      expect(found.map((x) => x.runId).sort()).toEqual([quiet.id, waiting.id].sort());
      // A save makes a run current again.
      const q = (await s.getRun('t1', quiet.id))!;
      await s.saveRun(q, []);
      expect((await s.stuckRuns({ quietBefore: at(-60_000), limit: 10 })).map((x) => x.runId)).toEqual([waiting.id]);
    });

    it('counts open runs by status across tenants, when it supports openRuns', async () => {
      const { s } = await setup();
      if (!s.openRuns) return;
      for (const [t, status] of [['t1', 'queued'], ['t2', 'queued'], ['t1', 'waiting'], ['t1', 'succeeded']] as const) await s.createRun(run(t, { status }), state(), [], 0);
      expect(await s.openRuns()).toEqual({ queued: 2, waiting: 1 });
    });

    it('gives each worker different due schedules, until the claim ends, when it supports claimSchedules', async () => {
      const { s, clock } = await setup();
      if (!s.claimSchedules) return;
      for (const id of ['wf_1', 'wf_2', 'wf_3']) await s.putSchedule({ tenantId: 't1', workflowId: id, definitionHash: 'sha256:a', cron: '* * * * *', timezone: 'UTC', missed: 'once', nextAt: '2026-03-02T10:00:00.000Z' });
      const now = '2026-03-02T10:00:00.000Z';
      const a = await s.claimSchedules(now, 2, 30_000);
      const b = await s.claimSchedules(now, 2, 30_000);
      expect(a).toHaveLength(2);
      expect(b.map((x) => x.workflowId)).toEqual(['wf_1', 'wf_2', 'wf_3'].filter((id) => !a.some((x) => x.workflowId === id)));
      expect(await s.claimSchedules(now, 2, 30_000)).toHaveLength(0);
      // Advancing ends the claim; one never advanced is claimable again once it runs out.
      await s.advanceSchedule('t1', a[0].workflowId, now, '2026-03-02T10:01:00.000Z');
      clock.t += 31_000;
      expect((await s.claimSchedules(now, 5, 30_000)).map((x) => x.workflowId).sort()).toEqual([a[1].workflowId, b[0].workflowId].sort());
    });

    it('deletes runs by ID and by subject key, in any status named, with their events and blobs, only for their tenant', async () => {
      const { s } = await setup();
      const a = run('t1', { status: 'succeeded', subjects: ['person:ann', 'submission:1'] });
      const b = run('t1', { status: 'waiting', subjects: ['person:ann'] });
      const c = run('t1', { status: 'succeeded', subjects: ['person:bob'] });
      const d = run('t2', { status: 'succeeded', subjects: ['person:ann'] });
      for (const r of [a, b, c, d]) await s.createRun(r, state(), [evt(r)], 0);
      const blob = await s.putBlob('t1', a.id, '"x"');
      expect((await s.listRuns('t1', { subject: 'person:ann' }, { limit: 10 })).items.map((r) => r.id).sort()).toEqual([a.id, b.id].sort());
      expect(await s.countRuns('t1', { subject: 'submission:1' })).toBe(1);
      expect(await s.deleteRuns('t1', { subject: 'person:ann', status: ['succeeded', 'waiting'] })).toBe(2);
      expect(await s.getRun('t1', a.id)).toBeNull();
      expect(await s.getRun('t1', b.id)).toBeNull();
      expect(await s.listEvents('t1', a.id)).toHaveLength(0);
      expect(await s.getBlob('t1', blob)).toBeNull();
      expect(await s.getRun('t2', d.id)).not.toBeNull();
      expect(await s.deleteRuns('t1', { ids: [c.id] })).toBe(1);
      expect(await s.getRun('t1', c.id)).toBeNull();
    });

    it('leaves replays and re-runs out when asked (metering)', async () => {
      const { s } = await setup();
      await s.createRun(run('t1'), state(), [], 0);
      await s.createRun(run('t1', { replayOf: 'run_x' }), state(), [], 0);
      await s.createRun(run('t1', { rerunOf: { runId: 'run_x', version: 1, definitionHash: 'sha256:0' } }), state(), [], 0);
      expect(await s.countRuns('t1', { replays: false })).toBe(1);
      expect(await s.countRuns('t1', {})).toBe(3);
    });

    it('prunes expired counters and claims, and blobs a finished run no longer names, when it supports prune', async () => {
      const { s, clock } = await setup();
      if (!s.prune) return;
      await s.claimOnce('t1\u0001webhook\u0001d1', 1000);
      await s.claimOnce('t1\u0001webhook\u0001d2', 60_000);
      await s.bump?.('t1\u0001throttle\u0001wf', 1, 1000);
      const done = run('t1', { status: 'succeeded' });
      const live = run('t1', { status: 'running' });
      await s.createRun(done, state(), [], 0);
      await s.createRun(live, state(), [], 0);
      const kept = await s.putBlob('t1', done.id, '"kept"');
      const stale = await s.putBlob('t1', done.id, '"replaced"');
      const running = await s.putBlob('t1', live.id, '"not yet saved"');
      const d = (await s.getRun('t1', done.id))!;
      d.run.output = { $ref: kept };
      await s.saveRun(d, []);
      clock.t += 5000;
      const r = await s.prune({ now: new Date(clock.t).toISOString(), limit: 100 });
      expect(r.claims).toBe(1);
      expect(r.blobs).toBe(1);
      expect(await s.getBlob('t1', kept)).toBe('"kept"');
      expect(await s.getBlob('t1', stale)).toBeNull();
      // A running run's blob may be on its way into a save.
      expect(await s.getBlob('t1', running)).toBe('"not yet saved"');
      expect(await s.claimOnce('t1\u0001webhook\u0001d2', 60_000)).toBe(false);
      expect(await s.claimOnce('t1\u0001webhook\u0001d1', 60_000)).toBe(true);
    });

    it('prunes finished runs queued before a time, for one tenant or all, never unfinished ones, when it supports pruneRuns', async () => {
      const { s } = await setup();
      if (!s.pruneRuns) return;
      const old = (t: string, status: RunRecord['status']) => run(t, { status, queuedAt: '2026-01-01T00:00:00.000Z' });
      const runs = [old('t1', 'succeeded'), old('t1', 'failed'), old('t2', 'succeeded'), old('t1', 'waiting'), run('t1', { status: 'succeeded', queuedAt: '2026-03-01T00:00:00.000Z' })];
      for (const r of runs) await s.createRun(r, state(), [], 0);
      expect(await s.pruneRuns({ before: '2026-02-01T00:00:00.000Z', tenantId: 't1', limit: 1 })).toEqual({ t1: 1 });
      expect(await s.pruneRuns({ before: '2026-02-01T00:00:00.000Z', limit: 100 })).toEqual({ t1: 1, t2: 1 });
      expect(await s.getRun('t1', runs[3].id)).not.toBeNull();
      expect(await s.getRun('t1', runs[4].id)).not.toBeNull();
      expect(await s.countRuns('t1', {})).toBe(2);
    });

    it('claims a key once within its time to live', async () => {
      const { s, clock } = await setup();
      expect(await s.claimOnce('webhook:t1:d1', 1000)).toBe(true);
      expect(await s.claimOnce('webhook:t1:d1', 1000)).toBe(false);
      clock.t += 2000;
      expect(await s.claimOnce('webhook:t1:d1', 1000)).toBe(true);
    });

    it('frees a released claim at once, and only that one, when it supports releasing', async () => {
      const { s } = await setup();
      if (!s.releaseClaim) return;
      expect(await s.claimOnce('t1\u0001refresh\u0001c1', 30_000)).toBe(true);
      expect(await s.claimOnce('t1\u0001refresh\u0001c2', 30_000)).toBe(true);
      await s.releaseClaim('t1\u0001refresh\u0001c1');
      expect(await s.claimOnce('t1\u0001refresh\u0001c1', 30_000)).toBe(true);
      expect(await s.claimOnce('t1\u0001refresh\u0001c2', 30_000)).toBe(false);
      await s.releaseClaim('t1\u0001refresh\u0001never');
    });
  });
}

/**
 * Registers the queue conformance tests for an adapter, built fresh
 * for each test with the clock it must use.
 */
export function describeQueueConformance(name: string, create: (clock: Clock) => Promise<QueueAdapter> | QueueAdapter, t: ConformanceTest): void {
  const { describe, it, expect } = t;
  const setup = async () => {
    const clock = new TestClock();
    return { clock, q: await create(clock) };
  };
  const job = (tenantId: string, runId: string) => ({ kind: 'advance' as const, tenantId, runId });

  describe(`${name}: queue conformance`, () => {
    it('leases only the tenants asked for, or all but some, when it honours tenant filters', async () => {
      const { q } = await setup();
      if (!q.tenantFilter) return;
      for (const t of ['t1', 't2', 't3']) await q.enqueue(job(t, `r_${t}`));
      expect((await q.dequeue({ limit: 5, leaseMs: 10_000, tenants: { only: ['t2'] } })).map((j) => j.tenantId)).toEqual(['t2']);
      expect((await q.dequeue({ limit: 5, leaseMs: 10_000, tenants: { except: ['t1'] } })).map((j) => j.tenantId)).toEqual(['t3']);
      expect((await q.dequeue({ limit: 5, leaseMs: 10_000 })).map((j) => j.tenantId)).toEqual(['t1']);
    });

    it('leases a due job to one worker at a time', async () => {
      const { q } = await setup();
      await q.enqueue(job('t1', 'r1'));
      const [a] = await q.dequeue({ limit: 5, leaseMs: 10_000 });
      expect(a.runId).toBe('r1');
      expect(a.deliveries).toBe(1);
      expect(await q.dequeue({ limit: 5, leaseMs: 10_000 })).toHaveLength(0);
      await q.ack(a);
      expect((await q.stats()).leased).toBe(0);
    });

    it('deletes a tenant’s jobs, leased or not, and only theirs, when it supports deleteTenant', async () => {
      const { q } = await setup();
      if (!q.deleteTenant) return;
      await q.enqueue(job('t1', 'r1'));
      await q.enqueue(job('t1', 'r2'));
      await q.enqueue(job('t2', 'r3'));
      await q.dequeue({ limit: 1, leaseMs: 10_000 });
      expect(await q.deleteTenant('t1')).toBe(2);
      const rest = await q.dequeue({ limit: 10, leaseMs: 10_000 });
      expect(rest.map((j) => j.runId)).toEqual(['r3']);
    });

    it('re-delivers a job whose lease expired', async () => {
      const { q, clock } = await setup();
      await q.enqueue(job('t1', 'r1'));
      const [a] = await q.dequeue({ limit: 1, leaseMs: 1000 });
      expect((await q.stats()).expiredLeases).toBe(0);
      clock.t += 1500;
      expect((await q.stats()).expiredLeases).toBe(1);
      expect(await q.extend(a, 1000)).toBe(false);
      const [b] = await q.dequeue({ limit: 1, leaseMs: 1000 });
      expect(b.deliveries).toBe(2);
      await q.ack(a);
      expect((await q.stats()).leased).toBe(1);
    });

    it('extends a live lease', async () => {
      const { q, clock } = await setup();
      await q.enqueue(job('t1', 'r1'));
      const [a] = await q.dequeue({ limit: 1, leaseMs: 1000 });
      clock.t += 800;
      expect(await q.extend(a, 1000)).toBe(true);
      clock.t += 800;
      expect(await q.dequeue({ limit: 1, leaseMs: 1000 })).toHaveLength(0);
    });

    it('holds delayed jobs until they are due, and releases with a new time', async () => {
      const { q, clock } = await setup();
      await q.enqueue(job('t1', 'r1'), clock.t + 5000);
      expect(await q.dequeue({ limit: 1, leaseMs: 1000 })).toHaveLength(0);
      expect((await q.stats()).delayed).toBe(1);
      clock.t += 5000;
      const [a] = await q.dequeue({ limit: 1, leaseMs: 1000 });
      await q.release(a, clock.t + 3000);
      expect(await q.dequeue({ limit: 1, leaseMs: 1000 })).toHaveLength(0);
      clock.t += 3000;
      expect(await q.dequeue({ limit: 1, leaseMs: 1000 })).toHaveLength(1);
    });

    it('keeps one tenant’s backlog from starving another', async () => {
      const { q } = await setup();
      for (let i = 0; i < 200; i++) await q.enqueue(job('big', `b${i}`));
      for (let i = 0; i < 3; i++) await q.enqueue(job('small', `s${i}`));
      const first: string[] = [];
      for (let i = 0; i < 6; i++) {
        const [j] = await q.dequeue({ limit: 1, leaseMs: 60_000 });
        first.push(j.tenantId);
        await q.ack(j);
      }
      expect(first.filter((x) => x === 'small')).toHaveLength(3);
    });

    it('caps a tenant’s leased jobs and a workflow’s', async () => {
      const { q } = await setup();
      for (let i = 0; i < 5; i++) await q.enqueue(job('t1', `r${i}`));
      await q.enqueue(job('t2', 'x'));
      const got = await q.dequeue({ limit: 10, leaseMs: 60_000, tenantCap: (t) => (t === 't1' ? 2 : 10) });
      expect(got.filter((j) => j.tenantId === 't1')).toHaveLength(2);
      expect(got.filter((j) => j.tenantId === 't2')).toHaveLength(1);
      const { q: q2 } = await setup();
      for (let i = 0; i < 3; i++) await q2.enqueue({ ...job('t1', `w${i}`), workflowKey: 't1/wf', workflowCap: 1 });
      expect(await q2.dequeue({ limit: 10, leaseMs: 60_000 })).toHaveLength(1);
    });

    it('lists a run’s jobs, due, delayed or leased, when it supports jobsFor', async () => {
      const { q, clock } = await setup();
      if (!q.jobsFor) return;
      await q.enqueue(job('t1', 'r1'));
      await q.enqueue({ kind: 'wake', tenantId: 't1', runId: 'r1', waitId: 'w1' }, clock.t + 60_000);
      await q.enqueue(job('t2', 'r1'));
      await q.dequeue({ limit: 1, leaseMs: 10_000, tenants: q.tenantFilter ? { only: ['t1'] } : undefined });
      const kinds = (await q.jobsFor('t1', 'r1')).map((j) => `${j.kind}:${j.waitId ?? ''}`).sort();
      expect(kinds).toEqual(['advance:', 'wake:w1']);
      expect(await q.jobsFor('t1', 'nope')).toHaveLength(0);
    });

    it('reports each tenant’s lag, the longest first, when it supports tenantLag', async () => {
      const { q, clock } = await setup();
      if (!q.tenantLag) return;
      await q.enqueue(job('t1', 'r1'));
      clock.t += 1000;
      await q.enqueue(job('t2', 'r2'));
      await q.enqueue(job('t2', 'r3'));
      await q.enqueue(job('t3', 'r4'), clock.t + 60_000);
      clock.t += 500;
      expect(await q.tenantLag(10)).toEqual([
        { tenantId: 't1', due: 1, oldestDueMs: 1500 },
        { tenantId: 't2', due: 2, oldestDueMs: 500 },
      ]);
      expect(await q.tenantLag(1)).toHaveLength(1);
    });

    it('reports its depth', async () => {
      const { q, clock } = await setup();
      await q.enqueue(job('t1', 'r1'));
      await q.enqueue(job('t1', 'r2'), clock.t + 60_000);
      clock.t += 2000;
      const s = await q.stats();
      expect(s.due).toBe(1);
      expect(s.delayed).toBe(1);
      expect(s.oldestDueMs).toBe(2000);
    });
  });
}

/* ------------------------------- durability ------------------------------- */

/** A storage and queue pair, as a runtime uses them. */
export interface AdapterPair {
  storage: StorageAdapter;
  queue: QueueAdapter;
}

const node = (id: string, type: string, settings: Record<string, unknown> = {}) => ({ id, type, name: id, settings, x: 0, y: 0 });
const edge = (from: string, to: string, port?: string) => ({ id: `${from}-${to}${port ? `-${port}` : ''}`, from, to, ...(port ? { port } : {}) });
const flow = (id: string, nodes: WorkflowDefinition['nodes'], edges: WorkflowDefinition['edges']): WorkflowDefinition => ({ id, schemaVersion: 1, version: 1, name: id, nodes, edges });
const mail = (id: string) => node(id, 'email.send', { to: 'a@example.com', subject: 's', body: 'b' });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Registers the durability conformance tests for a storage
 * and queue pair: what the runtime on them does when a save, an enqueue, an
 * ack or a lease fails, or a step's output can't be stored. A pair with an
 * outbox (`storage.outbox === queue`) never strands a run; one without must
 * let `runtime.sweep()` find it again, or those cases are skipped — the
 * weaker guarantee documented in the embedding guide.
 */
export function describeDurabilityConformance(name: string, create: (clock: Clock) => Promise<AdapterPair> | AdapterPair, t: ConformanceTest): void {
  const { describe, it, expect } = t;
  const setup = async (o: Partial<RuntimeOptions> & { sends?: string[] } = {}) => {
    const clock = new TestClock();
    const pair = await create(clock);
    const sends = o.sends ?? [];
    const tokens: string[] = [];
    const runtime = createRuntime({
      ...o,
      ...pair,
      clock,
      deliverApproval: (d) => void tokens.push(...d.to.map((t) => t.token)),
      handlers: { 'email.send': (ctx: StepContext) => (sends.push(ctx.node.id), { output: { sent: true } }), ...o.handlers },
    });
    const sweeps = !!pair.storage.stuckRuns && !!pair.queue.jobsFor;
    const outbox = pair.storage.outbox === pair.queue;
    /** Works due jobs, moving the clock on `stepMs` at a time, sweeping as a worker would. */
    const settle = async (ms: number, stepMs = 60_000) => {
      for (let e = 0; e <= ms; e += stepMs) {
        await runtime.drain();
        if (sweeps) await runtime.sweep({ quietMs: 5 * 60_000 });
        clock.t += stepMs;
      }
      await runtime.drain();
    };
    return { clock, ...pair, runtime, sends, tokens, settle, sweeps, outbox };
  };

  describe(`${name}: durability conformance`, () => {
    it('fails a step whose output can’t be stored, once, instead of failing its job for ever', async () => {
      const calls: string[] = [];
      const circular: Record<string, unknown> = {};
      circular.self = circular;
      const outputs: Record<string, unknown> = { big: { text: 'x'.repeat(5000) }, cycle: circular, surrogate: { text: 'a\ud800b' } };
      const h = await setup({
        limits: { outputBytes: 1000, inlineOutputBytes: 500 },
        handlers: { 'email.send': (ctx: StepContext) => (calls.push(ctx.node.id), { output: outputs[String(ctx.raw.subject)] }) },
      });
      const one = (subject: string) => flow(`wf_${subject}`, [node('t', 'trigger.manual'), node('m', 'email.send', { to: 'a@example.com', subject, body: 'b' })], [edge('t', 'm')]);
      const big = await h.runtime.start(one('big'), {}, { tenantId: 't1' });
      const cycle = await h.runtime.start(one('cycle'), {}, { tenantId: 't1' });
      const surrogate = await h.runtime.start(one('surrogate'), {}, { tenantId: 't1' });
      await h.settle(30 * 60_000);
      const got = async (id: string) => (await h.runtime.get('t1', id))!;
      expect((await got(big.id)).error?.code).toBe('limit.output');
      expect((await got(cycle.id)).error?.code).toBe('step.output');
      // A lone surrogate is stored, as U+FFFD where the database can't hold it.
      expect((await got(surrogate.id)).status).toBe('succeeded');
      expect(calls).toHaveLength(3);
    });

    it('fails a run whose job keeps failing outside its steps with run.poison, rather than repeat a step for ever', async () => {
      const h = await setup({ maxDeliveries: 3 });
      const save = h.storage.saveRun.bind(h.storage);
      // A save the store refuses every time, after the step ran.
      h.storage.saveRun = async (stored, events, jobs) => {
        if (stored.run.steps.m?.status === 'succeeded') throw new Error('refused');
        return save(stored, events, jobs);
      };
      const r = await h.runtime.start(flow('wf_poison', [node('t', 'trigger.manual'), mail('m')], [edge('t', 'm')]), {}, { tenantId: 't1' });
      await h.settle(30 * 60_000, 30_000);
      const done = (await h.runtime.get('t1', r.id))!;
      expect(done.status).toBe('failed');
      expect(done.error?.code).toBe('run.poison');
      expect(h.sends.length).toBeLessThanOrEqual(3);
    });

    it('loses no delay when the queue fails right after the wait is saved', async () => {
      const h = await setup();
      if (!h.outbox && !h.sweeps) return;
      const enqueue = h.queue.enqueue.bind(h.queue);
      let fail = true;
      h.queue.enqueue = async (job, at) => {
        if (job.kind === 'wake' && fail) {
          fail = false;
          throw new Error('connection reset');
        }
        return enqueue(job, at);
      };
      const r = await h.runtime.start(flow('wf_delay', [node('t', 'trigger.manual'), node('d', 'logic.delay', { amount: 1, unit: 'minutes' }), mail('m')], [edge('t', 'd'), edge('d', 'm')]), {}, { tenantId: 't1' });
      await h.settle(3 * 3_600_000);
      expect((await h.runtime.get('t1', r.id))!.status).toBe('succeeded');
      expect(h.sends).toEqual(['m']);
    });

    it('goes on after an approval decided while the queue fails', async () => {
      const h = await setup();
      if (!h.outbox && !h.sweeps) return;
      const r = await h.runtime.start(
        flow('wf_ok', [node('t', 'trigger.manual'), node('a', 'approval.request', { approver: 'boss', message: 'ok?' }), mail('m')], [edge('t', 'a'), edge('a', 'm', 'approved')]),
        {},
        { tenantId: 't1' }
      );
      await h.runtime.drain();
      await sleep(0);
      const enqueue = h.queue.enqueue.bind(h.queue);
      let fail = true;
      h.queue.enqueue = async (job, at) => {
        if (job.kind === 'advance' && fail) {
          fail = false;
          throw new Error('connection reset');
        }
        return enqueue(job, at);
      };
      await h.runtime.resumeWait(h.tokens[0], { decision: 'approved' }).catch(() => undefined);
      await h.settle(3_600_000);
      expect((await h.runtime.get('t1', r.id))!.status).toBe('succeeded');
      expect(h.sends).toEqual(['m']);
    });

    it('can’t run a step twice when acking its job fails, when the storage has an outbox', async () => {
      const calls: string[] = [];
      const h = await setup({ handlers: { 'email.send': async (ctx: StepContext) => (calls.push(ctx.node.id), ctx.node.id === 'b' && (await sleep(800)), { output: {} }) } });
      if (!h.outbox) return;
      h.queue.ack = async () => {
        throw new Error('connection reset');
      };
      const r = await h.runtime.start(flow('wf_ack', [node('t', 'trigger.manual'), mail('a'), mail('b'), mail('c')], [edge('t', 'a'), edge('a', 'b'), edge('b', 'c')]), {}, { tenantId: 't1' });
      const w = h.runtime.work({ concurrency: 3, pollMs: 10, scheduleEveryMs: 1e9, sweepEveryMs: 0 });
      for (let i = 0; i < 200 && !calls.includes('b'); i++) await sleep(10);
      // While b runs, the jobs that ran the trigger and a come due again: never acked, they would run b a second time.
      h.clock.t += 5000;
      for (let i = 0; i < 300 && (await h.runtime.get('t1', r.id))!.status !== 'succeeded'; i++) await sleep(10);
      await w.stop();
      expect((await h.runtime.get('t1', r.id))!.status).toBe('succeeded');
      expect(calls).toEqual(['a', 'b', 'c']);
    });

    it('starts a schedule tick whose run failed to start on the next pass, once', async () => {
      const h = await setup();
      await h.runtime.activate(flow('wf_hourly', [node('t', 'trigger.schedule', { cron: '0 * * * *', timezone: 'UTC' }), mail('m')], [edge('t', 'm')]), { tenantId: 't1' });
      h.clock.t = Date.parse('2026-03-02T11:00:30Z');
      const createRun = h.storage.createRun.bind(h.storage);
      let fail = true;
      h.storage.createRun = async (...a) => {
        if (fail) {
          fail = false;
          throw new Error('connection reset');
        }
        return createRun(...a);
      };
      expect(await h.runtime.runSchedules()).toBe(0);
      // Claimed for 30 s by the worker that failed (G-27), then due again.
      h.clock.t += 31_000;
      expect(await h.runtime.runSchedules()).toBe(1);
      h.clock.t = Date.parse('2026-03-02T11:30:00Z');
      expect(await h.runtime.runSchedules()).toBe(0);
      expect((await h.runtime.list('t1')).items).toHaveLength(1);
    });

    it('stops a step whose lease was lost, and only the worker that took the job over saves it', async () => {
      const seen: string[] = [];
      const h = await setup({
        handlers: {
          'email.send': (ctx: StepContext) =>
            seen.length
              ? (seen.push('second'), { output: { n: 2 } })
              : new Promise((resolve) => {
                  seen.push('first');
                  ctx.signal.addEventListener('abort', () => (seen.push('aborted'), resolve({ output: { n: 1 } })));
                }),
        },
      });
      const extend = h.queue.extend.bind(h.queue);
      let lost = true;
      h.queue.extend = async (job, ms) => (lost ? ((lost = false), false) : extend(job, ms));
      const r = await h.runtime.start(flow('wf_lease', [node('t', 'trigger.manual'), mail('m')], [edge('t', 'm')]), {}, { tenantId: 't1' });
      await h.runtime.drain({ maxJobs: 1 });
      const w = h.runtime.work({ leaseMs: 1500, pollMs: 20, scheduleEveryMs: 1e9 });
      for (let i = 0; i < 200 && !seen.includes('aborted'); i++) await sleep(20);
      // The lease the first worker held runs out; the job goes to whoever leases it next.
      h.clock.t += 2000;
      for (let i = 0; i < 200 && (await h.runtime.get('t1', r.id))!.status !== 'succeeded'; i++) await sleep(20);
      await w.stop();
      const done = (await h.runtime.get('t1', r.id))!;
      expect(seen).toEqual(['first', 'aborted', 'second']);
      expect(done.status).toBe('succeeded');
      expect(done.steps.m.output).toEqual({ n: 2 });
      expect(done.steps.m.attempts).toHaveLength(1);
    });

    it('keeps working when the queue throws while extending or giving back a job', async () => {
      const unhandled: unknown[] = [];
      const onUnhandled = (e: unknown) => unhandled.push(e);
      const proc = (globalThis as { process?: { on(e: string, f: (x: unknown) => void): void; off(e: string, f: (x: unknown) => void): void } }).process;
      proc?.on('unhandledRejection', onUnhandled);
      try {
        const h = await setup({ handlers: { 'email.send': async () => (await sleep(1300), { output: {} }) } });
        h.queue.extend = async () => {
          throw new Error('connection reset');
        };
        h.queue.release = async () => {
          throw new Error('connection reset');
        };
        const getRun = h.storage.getRun.bind(h.storage);
        let fail = true;
        h.storage.getRun = async (...a) => {
          if (fail) {
            fail = false;
            throw new Error('connection reset');
          }
          return getRun(...a);
        };
        const r = await h.runtime.start(flow('wf_throws', [node('t', 'trigger.manual'), mail('m')], [edge('t', 'm')]), {}, { tenantId: 't1' });
        const w = h.runtime.work({ leaseMs: 1500, pollMs: 20, scheduleEveryMs: 1e9 });
        await sleep(100);
        // The job that failed couldn't be given back; it comes again once its lease runs out.
        h.clock.t += 2000;
        for (let i = 0; i < 200 && (await h.runtime.get('t1', r.id))!.status !== 'succeeded'; i++) await sleep(20);
        await w.stop();
        expect((await h.runtime.get('t1', r.id))!.status).toBe('succeeded');
      } finally {
        proc?.off('unhandledRejection', onUnhandled);
      }
      expect(unhandled).toHaveLength(0);
    });

    it('gives back the jobs still running when stop() reaches its deadline', async () => {
      let started = false;
      let aborted = false;
      const h = await setup({
        handlers: {
          'email.send': (ctx: StepContext) =>
            new Promise(() => {
              started = true;
              ctx.signal.addEventListener('abort', () => (aborted = true));
            }),
        },
      });
      await h.runtime.start(flow('wf_stop', [node('t', 'trigger.manual'), mail('m')], [edge('t', 'm')]), {}, { tenantId: 't1' });
      await h.runtime.drain({ maxJobs: 1 });
      const w = h.runtime.work({ leaseMs: 60_000, pollMs: 20, scheduleEveryMs: 1e9 });
      for (let i = 0; i < 200 && !started; i++) await sleep(10);
      const before = Date.now();
      await w.stop({ deadlineMs: 50 });
      expect(Date.now() - before).toBeLessThanOrEqual(3000);
      expect(aborted).toBe(true);
      const st = await h.queue.stats();
      expect(st.leased).toBe(0);
      expect(st.due).toBe(1);
    });

    it('keeps the host’s reference on the run and on every event, run.queued first, a scheduled run’s from beforeStart', async () => {
      const h = await setup({ beforeStart: (info) => (info.source === 'schedule' ? { hostRef: 'reservation_tick' } : undefined) });
      const every = async (runId: string, ref: string) => {
        const events = await h.storage.listEvents('t1', runId);
        expect(events[0]?.type).toBe('run.queued');
        expect(events.length).toBeGreaterThan(2);
        expect(events.filter((e) => e.hostRef !== ref).map((e) => e.type)).toEqual([]);
      };
      const r = await h.runtime.start(flow('wf_ref', [node('t', 'trigger.manual'), node('d', 'logic.delay', { amount: 1, unit: 'minutes' }), mail('m')], [edge('t', 'd'), edge('d', 'm')]), {}, { tenantId: 't1', hostRef: 'reservation_1' });
      await h.settle(120_000);
      const done = (await h.runtime.get('t1', r.id))!;
      expect([done.status, done.hostRef]).toEqual(['succeeded', 'reservation_1']);
      await every(r.id, 'reservation_1');
      // A schedule tick the runtime starts itself gets the one beforeStart gave.
      await h.runtime.activate(flow('wf_hourly', [node('t', 'trigger.schedule', { cron: '0 * * * *', timezone: 'UTC' }), mail('m')], [edge('t', 'm')]), { tenantId: 't1' });
      h.clock.t = Date.parse('2026-03-02T11:00:30Z');
      expect(await h.runtime.runSchedules()).toBe(1);
      await h.runtime.drain();
      const [tick] = (await h.runtime.list('t1', { workflowId: 'wf_hourly' })).items;
      expect([tick.status, tick.hostRef]).toEqual(['succeeded', 'reservation_tick']);
      await every(tick.id, 'reservation_tick');
      // A run without one has none.
      const plain = await h.runtime.start(flow('wf_plain', [node('t', 'trigger.manual'), mail('m')], [edge('t', 'm')]), {}, { tenantId: 't1' });
      await h.runtime.drain();
      expect('hostRef' in (await h.runtime.get('t1', plain.id))!).toBe(false);
      expect((await h.storage.listEvents('t1', plain.id)).some((e) => 'hostRef' in e)).toBe(false);
    });
  });
}

/* ---------------------------- a host's own write --------------------------- */

/**
 * Registers the conformance tests for a storage adapter's `onCreateRun`: a
 * host's own write, such as metering, in the step that creates each run.
 * `create` builds the pair with the hook it's given. It's called once per run
 * created, with its `hostRef` and `run.queued`, never for a repeated
 * delivery, and a hook that throws leaves no run and no job behind.
 */
export function describeCreateRunConformance(
  name: string,
  create: (clock: Clock, onCreateRun: CreateRunHook<unknown>) => Promise<AdapterPair> | AdapterPair,
  t: ConformanceTest,
): void {
  const { describe, it, expect } = t;
  const setup = async () => {
    const clock = new TestClock();
    const seen: CreatedRun[] = [];
    let refuse: string | undefined;
    const pair = await create(clock, (created) => {
      if (refuse) throw new Error(refuse);
      seen.push(created);
    });
    const sends: string[] = [];
    const runtime = createRuntime({ ...pair, clock, handlers: { 'email.send': (ctx: StepContext) => (sends.push(ctx.node.id), { output: { sent: true } }) } });
    return { clock, ...pair, runtime, seen, sends, refuse: (message?: string) => void (refuse = message) };
  };
  const wf = flow('wf_metered', [node('t', 'trigger.manual'), mail('m')], [edge('t', 'm')]);

  describe(`${name}: a host's write with each run created`, () => {
    it('is called once for each run created, with its hostRef and run.queued', async () => {
      const h = await setup();
      const r = await h.runtime.start(wf, {}, { tenantId: 't1', hostRef: 'reservation_1' });
      expect(h.seen.map((c) => [c.run.id, c.run.tenantId, c.run.hostRef, c.events[0]?.type])).toEqual([[r.id, 't1', 'reservation_1', 'run.queued']]);
      await h.runtime.drain();
      expect((await h.runtime.get('t1', r.id))!.status).toBe('succeeded');
      expect(h.seen).toHaveLength(1);
    });

    it('isn’t called for a repeated delivery that finds the earlier run', async () => {
      const h = await setup();
      const first = await h.runtime.start(wf, {}, { tenantId: 't1', idempotencyKey: 'delivery-1' });
      const again = await h.runtime.start(wf, {}, { tenantId: 't1', idempotencyKey: 'delivery-1' });
      expect(again.id).toBe(first.id);
      expect(h.seen.map((c) => c.run.id)).toEqual([first.id]);
    });

    it('refuses the run when it throws: no run, no job and no step, and the next start goes ahead', async () => {
      const h = await setup();
      h.refuse('plan used up');
      const err = await h.runtime.start(wf, {}, { tenantId: 't1', hostRef: 'reservation_2', idempotencyKey: 'delivery-2' }).then(
        () => null,
        (e: unknown) => e as Error,
      );
      expect(err?.message).toBe('plan used up');
      await h.runtime.drain();
      expect((await h.storage.listRuns('t1', {}, { limit: 10 })).items).toEqual([]);
      expect(h.sends).toEqual([]);
      // Nothing was kept under the key: a later delivery with it is a new run.
      h.refuse();
      const r = await h.runtime.start(wf, {}, { tenantId: 't1', hostRef: 'reservation_2', idempotencyKey: 'delivery-2' });
      await h.runtime.drain();
      expect((await h.runtime.get('t1', r.id))!.status).toBe('succeeded');
      expect(h.seen.map((c) => c.run.id)).toEqual([r.id]);
      expect(h.sends).toEqual(['m']);
    });
  });
}
