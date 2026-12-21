import { describe, it, expect, vi } from 'vitest';
import { createTestRuntime, fakeCredentials } from '../testing';
import { describeCreateRunConformance, describeDurabilityConformance, describeQueueConformance, describeStorageConformance } from '../testing/conformance';
import { MemoryQueue, MemoryStorage } from './memory';
import { FatalError, InvalidDefinitionError, LimitError, QuotaError, RetryableError, TokenError } from './errors';
import type { RunEvent, StepHandler } from './types';
import type { WorkflowDefinition, WorkflowNode, WorkflowEdge } from '../format/types';

describeStorageConformance('MemoryStorage', (clock) => new MemoryStorage(clock), { describe, it, expect: expect as never });
describeQueueConformance('MemoryQueue', (clock) => new MemoryQueue(clock), { describe, it, expect: expect as never });
describeStorageConformance('MemoryStorage with an outbox', (clock) => new MemoryStorage(clock, { outbox: new MemoryQueue(clock) }), { describe, it, expect: expect as never });
describeDurabilityConformance(
  'memory adapters with an outbox',
  (clock) => {
    const queue = new MemoryQueue(clock);
    return { storage: new MemoryStorage(clock, { outbox: queue }), queue };
  },
  { describe, it, expect: expect as never }
);
describeDurabilityConformance('memory adapters without an outbox', (clock) => ({ storage: new MemoryStorage(clock), queue: new MemoryQueue(clock) }), { describe, it, expect: expect as never });
describeCreateRunConformance(
  'memory adapters with an outbox',
  (clock, onCreateRun) => {
    const queue = new MemoryQueue(clock);
    return { storage: new MemoryStorage(clock, { outbox: queue, onCreateRun }), queue };
  },
  { describe, it, expect: expect as never }
);
describeCreateRunConformance('memory adapters without an outbox', (clock, onCreateRun) => ({ storage: new MemoryStorage(clock, { onCreateRun }), queue: new MemoryQueue(clock) }), { describe, it, expect: expect as never });

const T = 'tenant_a';

/** A workflow from a list of steps, connected in order unless edges are given. */
function wf(nodes: Array<Partial<WorkflowNode> & { id: string; type: string }>, edges?: Array<Omit<WorkflowEdge, 'id'>>, extra: Partial<WorkflowDefinition> = {}): WorkflowDefinition {
  const ns = nodes.map((n) => ({ settings: {}, ...n })) as WorkflowNode[];
  const es = (edges ?? ns.slice(1).map((n, i) => ({ from: ns[i].id, to: n.id }))).map((e, i) => ({ id: `e${i + 1}`, ...e }));
  return { id: 'wf_test', schemaVersion: 1, version: 1, name: 'Test', nodes: ns, edges: es, ...extra };
}
const manual = { id: 'start', type: 'trigger.manual', settings: { inputs: 'email' } };
const end = { id: 'end', type: 'flow.end', settings: { status: 'succeeded' } };
const types = (events: RunEvent[]) => events.map((e) => `${e.type}${e.nodeId ? `:${e.nodeId}` : ''}`);

describe('running a workflow', () => {
  it('runs each step once, follows the branch taken and skips the other', async () => {
    const h = createTestRuntime();
    const d = wf(
      [
        manual,
        { id: 'route', type: 'logic.if', settings: { logic: 'all', conditions: [{ left: '{{start.score}}', op: 'gte', right: '70' }] } },
        { id: 'hot', type: 'util.set', settings: { name: 'tier', value: 'hot' } },
        { id: 'cold', type: 'util.set', settings: { name: 'tier', value: 'cold' } },
        { id: 'shape', type: 'util.transform', settings: { mapping: 'tier: {{vars.tier}}\nemail: {{start.email | upper}}\nscore: {{start.score}}' } },
        end,
      ],
      [
        { from: 'start', to: 'route' },
        { from: 'route', to: 'hot', port: 'true' },
        { from: 'route', to: 'cold', port: 'false' },
        { from: 'hot', to: 'shape' },
        { from: 'cold', to: 'shape' },
        { from: 'shape', to: 'end' },
      ]
    );
    const run = await h.runtime.start(d, { email: 'jo@x.io', score: 82 }, { tenantId: T });
    expect(run.status).toBe('queued');
    await h.settle();
    const done = (await h.runtime.get(T, run.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.route).toMatchObject({ status: 'succeeded', port: 'true', output: { result: true } });
    expect(done.steps.cold).toMatchObject({ status: 'skipped', skipReason: 'branch' });
    expect(done.steps.shape.output).toEqual({ tier: 'hot', email: 'JO@X.IO', score: 82 });
    expect(done.definitionHash).toMatch(/^sha256:/);
    const ev = types(await h.runtime.events(T, run.id));
    expect(ev[0]).toBe('run.queued');
    expect(ev).toContain('step.skipped:cold');
    expect(ev[ev.length - 1]).toBe('run.succeeded');
  });

  it('refuses an invalid definition before anything runs (RUN-07)', async () => {
    const h = createTestRuntime();
    await expect(h.runtime.start(wf([{ id: 'x', type: 'util.set', settings: {} }]), {}, { tenantId: T })).rejects.toBeInstanceOf(InvalidDefinitionError);
  });

  it('refuses steps the tenant may not use (TEN-09)', async () => {
    const h = createTestRuntime({ allowedSteps: () => ['Triggers', 'flow.end'] });
    const d = wf([manual, { id: 'v', type: 'util.set', settings: { name: 'a', value: '1' } }, end]);
    await expect(h.runtime.start(d, {}, { tenantId: T })).rejects.toThrow(/isn’t available/);
  });

  it('starts one run for a repeated delivery (RUN-13)', async () => {
    const h = createTestRuntime();
    const d = wf([manual, end]);
    const a = await h.runtime.start(d, {}, { tenantId: T, idempotencyKey: 'sub_1' });
    const b = await h.runtime.start(d, {}, { tenantId: T, idempotencyKey: 'sub_1' });
    expect(b.id).toBe(a.id);
    expect(await h.runtime.usage(T)).toMatchObject({ production: 1, test: 0 });
  });

  it('asks beforeStart, which can refuse with a quota error (TEN-10)', async () => {
    const beforeStart = vi.fn(({ tenantId }: { tenantId: string }) => {
      if (tenantId === 'over') throw new QuotaError('Monthly runs used up');
    });
    const h = createTestRuntime({ beforeStart });
    await expect(h.runtime.start(wf([manual, end]), {}, { tenantId: 'over' })).rejects.toBeInstanceOf(QuotaError);
    await h.runtime.start(wf([manual, end]), {}, { tenantId: T });
    expect(beforeStart).toHaveBeenCalledWith({ tenantId: T, workflowId: 'wf_test', mode: 'production', source: 'manual' });
  });

  it('refuses a payload over the limit (RUN-36)', async () => {
    const h = createTestRuntime({ limits: { payloadBytes: 100 } });
    await expect(h.runtime.start(wf([manual, end]), { big: 'x'.repeat(200) }, { tenantId: T })).rejects.toMatchObject({ code: 'limit.payload' });
  });

  it('ends a filtered run as filtered', async () => {
    const h = createTestRuntime();
    const d = wf([manual, { id: 'only', type: 'logic.filter', settings: { conditions: [{ left: '{{start.email}}', op: 'notEmpty' }] } }, end]);
    const r = await h.runtime.start(d, { email: '' }, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('filtered');
  });

  it('routes a switch by case', async () => {
    const h = createTestRuntime();
    const d = wf(
      [manual, { id: 'size', type: 'logic.switch', settings: { value: '{{start.size}}', cases: 'small\nlarge' } }, { id: 'a', type: 'util.set', settings: { name: 'x', value: 'L' } }, end],
      [{ from: 'start', to: 'size' }, { from: 'size', to: 'a', port: 'case1' }, { from: 'size', to: 'end', port: 'default' }, { from: 'a', to: 'end' }]
    );
    const r = await h.runtime.start(d, { size: 'large' }, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.steps.size).toMatchObject({ port: 'case1', output: { matched: 'large' } });
  });

  it('passes straight through a disabled step', async () => {
    const h = createTestRuntime();
    const d = wf([manual, { id: 'off', type: 'util.set', settings: { name: 'x', value: '1' }, disabled: true }, end]);
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.off).toMatchObject({ status: 'skipped', skipReason: 'disabled' });
  });
});

describe('retries and failures (RUN-10, RUN-11, RUN-28)', () => {
  it('takes a step’s error output when it fails for good, and skips it when it succeeds (RUN-30)', async () => {
    const run = async (handler: StepHandler) => {
      const h = createTestRuntime({ handlers: { 'http.request': handler } });
      const d = wf(
        [
          manual,
          { id: 'call', type: 'http.request', settings: { url: 'https://api.example.com' }, options: { retries: 1 } },
          { id: 'ok', type: 'util.set', settings: { name: 'path', value: 'ok' } },
          { id: 'oops', type: 'util.set', settings: { name: 'path', value: 'failed: {{call.error.code}}' } },
        ],
        [
          { from: 'start', to: 'call' },
          { from: 'call', to: 'ok' },
          { from: 'call', to: 'oops', port: 'error' },
        ]
      );
      const r = await h.runtime.start(d, {}, { tenantId: T });
      await h.settle();
      return (await h.runtime.get(T, r.id))!;
    };
    const failed = await run(() => {
      throw new RetryableError('503', { code: 'http.503' });
    });
    expect(failed.status).toBe('succeeded');
    expect(failed.steps.call).toMatchObject({ status: 'failed', port: 'error', output: { error: { code: 'http.503' } } });
    expect(failed.steps.call.attempts).toHaveLength(2);
    expect(failed.steps.ok.status).toBe('skipped');
    expect(failed.steps.oops.output).toEqual({ name: 'path', value: 'failed: http.503' });

    const ok = await run(() => ({ output: { status: 200 } }));
    expect(ok.steps.oops.status).toBe('skipped');
    expect(ok.steps.ok.status).toBe('succeeded');
  });

  it('takes an error output inside a For each, for that item only (RUN-30)', async () => {
    const h = createTestRuntime({
      handlers: {
        'http.request': (ctx) => {
          if (ctx.settings.url === 'https://api.example.com/2') throw new FatalError('no');
          return { output: { ok: true } };
        },
      },
    });
    const d = wf(
      [
        manual,
        { id: 'each', type: 'logic.loop', settings: { items: '{{start.items}}', onItemError: 'stop' } },
        { id: 'call', type: 'http.request', settings: { url: 'https://api.example.com/{{item}}' } },
        { id: 'note', type: 'util.set', settings: { name: 'bad', value: '{{item}}' } },
      ],
      [
        { from: 'start', to: 'each' },
        { from: 'each', to: 'call', port: 'each' },
        { from: 'call', to: 'note', port: 'error' },
      ]
    );
    const r = await h.runtime.start(d, { items: [1, 2, 3] }, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.each.output).toMatchObject({ count: 3, failed: 0 });
  });

  it('fails a step whose template can’t be evaluated at once, without retrying', async () => {
    // Regression, found by the load test: an over-budget template was retried three times with backoff.
    const h = createTestRuntime();
    const d = wf([manual, { id: 'big', type: 'util.set', settings: { name: 'v', value: 'y'.repeat(1_000_001) } }]);
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    const run = (await h.runtime.get(T, r.id))!;
    expect(run.status).toBe('failed');
    expect(run.error?.code).toBe('expression.invalid');
    expect(run.steps.big.attempts).toHaveLength(1);
  });

  const step = (handler: StepHandler, options: Record<string, unknown> = {}) => ({
    handlers: { 'http.request': handler },
    def: wf([manual, { id: 'call', type: 'http.request', settings: { url: 'https://api.example.com' }, options }, end]),
  });

  it('retries a retryable error with backoff, then succeeds', async () => {
    let calls = 0;
    const { handlers, def } = step(() => {
      calls++;
      if (calls < 3) throw new RetryableError('503', { retryAfterMs: 10_000 });
      return { output: { status: 200 } };
    });
    const h = createTestRuntime({ handlers });
    const t0 = h.clock.now();
    const r = await h.runtime.start(def, {}, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.call.attempts).toHaveLength(3);
    expect(done.steps.call.attempts[0].error).toMatchObject({ retryable: true });
    expect(h.clock.now() - t0).toBeGreaterThanOrEqual(20_000);
    const failed = (await h.runtime.events(T, r.id)).filter((e) => e.type === 'step.failed');
    expect(failed.map((e) => e.data?.willRetry)).toEqual([true, true]);
  });

  it('doesn’t retry a fatal error, and fails the run at that step', async () => {
    let calls = 0;
    const { handlers, def } = step(() => {
      calls++;
      throw new FatalError('404 Not Found');
    });
    const h = createTestRuntime({ handlers });
    const r = await h.runtime.start(def, {}, { tenantId: T });
    await h.settle();
    expect(calls).toBe(1);
    expect((await h.runtime.get(T, r.id))!).toMatchObject({ status: 'failed', error: { nodeId: 'call', message: '404 Not Found' } });
  });

  it('stops after the step’s retries', async () => {
    let calls = 0;
    const { handlers, def } = step(() => {
      calls++;
      throw new Error('flaky');
    }, { retries: 2 });
    const h = createTestRuntime({ handlers });
    const r = await h.runtime.start(def, {}, { tenantId: T });
    await h.settle();
    expect(calls).toBe(3);
    expect((await h.runtime.get(T, r.id))!.status).toBe('failed');
  });

  it('continues past a failure with a warning when the step says so', async () => {
    const { handlers, def } = step(() => {
      throw new FatalError('bad');
    }, { onError: 'continue' });
    const h = createTestRuntime({ handlers });
    const r = await h.runtime.start(def, {}, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.call).toMatchObject({ status: 'failed', warning: 'bad', output: { error: { message: 'bad' } } });
  });

  it('times a step out and retries it (RUN-17)', async () => {
    let calls = 0;
    const handler: StepHandler = (ctx) =>
      new Promise((resolve, reject) => {
        calls++;
        if (calls > 1) return resolve({ output: { ok: true } });
        ctx.signal.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const { handlers, def } = step(handler, { timeout: 0.05 });
    const h = createTestRuntime({ handlers });
    const r = await h.runtime.start(def, {}, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.steps.call.attempts[0].error?.code).toBe('step.timeout');
    expect(done.status).toBe('succeeded');
  });

  it('retries a failed run from the failed step, keeping earlier outputs (RUN-14)', async () => {
    let ok = false;
    const counts = { set: 0 };
    const h = createTestRuntime({
      handlers: {
        'http.request': () => {
          if (!ok) throw new FatalError('down');
          return { output: { status: 200 } };
        },
        'util.set': (ctx) => {
          counts.set++;
          return { output: { name: 'a', value: ctx.raw.value }, vars: { a: ctx.raw.value } };
        },
      },
    });
    const d = wf([manual, { id: 'first', type: 'util.set', settings: { name: 'a', value: '1' } }, { id: 'call', type: 'http.request', settings: { url: 'https://x.example' } }, end]);
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('failed');
    ok = true;
    await h.runtime.retry(T, r.id);
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.status).toBe('succeeded');
    expect(counts.set).toBe(1);
    expect(done.steps.call.attempts).toHaveLength(2);
  });

  it('replays a run with its input, linked to the original (RUN-15)', async () => {
    const h = createTestRuntime();
    const r = await h.runtime.start(wf([manual, end]), { email: 'a@b.c' }, { tenantId: T });
    await h.settle();
    const again = await h.runtime.replay(T, r.id);
    expect(again).toMatchObject({ replayOf: r.id, input: { email: 'a@b.c' } });
    expect(again.id).not.toBe(r.id);
  });
});

describe('waits (RUN-25)', () => {
  it('waits three days without holding a worker, in milliseconds of test time', async () => {
    const h = createTestRuntime();
    const d = wf([manual, { id: 'pause', type: 'logic.delay', settings: { amount: 3, unit: 'days' } }, end]);
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.drain();
    const waiting = (await h.runtime.get(T, r.id))!;
    expect(waiting.status).toBe('waiting');
    expect(waiting.waiting).toMatchObject({ kind: 'delay', nodeId: 'pause' });
    const started = Date.now();
    await h.settle();
    expect(Date.now() - started).toBeLessThan(1000);
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.activeMs).toBeLessThan(1000);
  });

  const approval = () =>
    wf(
      [
        manual,
        { id: 'ok', type: 'approval.request', settings: { approver: 'boss@x.io', message: 'Approve {{start.email}}?', timeout: 48 } },
        { id: 'yes', type: 'util.set', settings: { name: 'd', value: 'yes' } },
        { id: 'no', type: 'util.set', settings: { name: 'd', value: 'no' } },
        { id: 'late', type: 'util.set', settings: { name: 'd', value: 'late' } },
        end,
      ],
      [
        { from: 'start', to: 'ok' },
        { from: 'ok', to: 'yes', port: 'approved' },
        { from: 'ok', to: 'no', port: 'rejected' },
        { from: 'ok', to: 'late', port: 'expired' },
        { from: 'yes', to: 'end' },
        { from: 'no', to: 'end' },
        { from: 'late', to: 'end' },
      ]
    );

  it('resumes an approval once, with a single-use token (RUN-26)', async () => {
    const h = createTestRuntime({ approvalLink: ({ token, decision }) => `https://app.example/approve?token=${token}&d=${decision}` });
    const requested: RunEvent[] = [];
    h.runtime.on('approval.requested', (e) => requested.push(e));
    const r = await h.runtime.start(approval(), { email: 'jo@x.io' }, { tenantId: T });
    await h.runtime.drain();
    await new Promise((res) => setTimeout(res, 0));
    // The token and links reach the deliverApproval hook only (G-17).
    const sent = h.approvals[0];
    expect(sent).toMatchObject({ kind: 'requested', runId: r.id, nodeId: 'ok', message: 'Approve jo@x.io?' });
    const live = sent.to[0];
    expect(live.approver).toBe('boss@x.io');
    expect(live.links!.approve).toContain(live.token);
    // No event — live or stored — and no saved run holds the token or links.
    expect(JSON.stringify(requested)).not.toContain(live.token);
    expect(JSON.stringify(await h.runtime.events(T, r.id))).not.toContain(live.token);
    expect(JSON.stringify(await h.storage.getRun(T, r.id))).not.toContain(live.token);

    await h.runtime.resumeWait(live.token, { decision: 'rejected', by: 'boss@x.io', comment: 'Too much' });
    await expect(h.runtime.resumeWait(live.token, { decision: 'approved' })).rejects.toBeInstanceOf(TokenError);
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.steps.ok).toMatchObject({ port: 'rejected', output: { decision: 'rejected', by: 'boss@x.io', comment: 'Too much' } });
    expect(done.steps.yes.status).toBe('skipped');
    expect(types(await h.runtime.events(T, r.id))).toEqual(expect.arrayContaining(['approval.decided:ok', 'run.resumed:ok']));
  });

  it('records the approver the token was sent to, never who the caller says decided (G-17)', async () => {
    const audits: Array<{ actor: unknown; action: string }> = [];
    const h = createTestRuntime({ audit: (e) => void audits.push(e) });
    const r = await h.runtime.start(approval(), { email: 'jo@x.io' }, { tenantId: T });
    await h.runtime.drain();
    // Regression: the payload's `by` was taken at its word, in the step's output and in the audit log.
    await h.runtime.resumeWait(h.tokenFor('ok'), { decision: 'approved', by: 'ceo@x.io' });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.steps.ok.output).toMatchObject({ decision: 'approved', by: 'boss@x.io' });
    expect(audits.find((a) => a.action === 'approval.decided')!.actor).toEqual({ type: 'user', id: 'boss@x.io' });
  });

  it('expires an approval at its deadline, exactly once, and refuses the late token', async () => {
    const h = createTestRuntime();
    const r = await h.runtime.start(approval(), {}, { tenantId: T });
    await h.settle();
    const token = h.tokenFor('ok');
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.steps.ok.port).toBe('expired');
    expect(done.steps.late.status).toBe('succeeded');
    await expect(h.runtime.resumeWait(token, { decision: 'approved' })).rejects.toBeInstanceOf(TokenError);
  });

  it('resolves waits at once in test runs, with the chosen outcome (TST-08)', async () => {
    const h = createTestRuntime();
    const run = await h.runtime.test(approval(), {}, { tenantId: T, outcomes: { ok: 'expired' } });
    expect(run.status).toBe('succeeded');
    expect(run.steps.ok.port).toBe('expired');
  });

  it('continues on the matching app event, and times out otherwise', async () => {
    const h = createTestRuntime();
    const d = wf(
      [
        manual,
        { id: 'paid', type: 'logic.waitForEvent', settings: { event: 'invoice.paid', matchKey: 'invoiceId', matchValue: '{{start.invoice}}', timeout: 2, unit: 'days' } },
        { id: 'thanks', type: 'util.set', settings: { name: 'x', value: '{{paid.event.payload.amount}}' } },
        end,
      ],
      [{ from: 'start', to: 'paid' }, { from: 'paid', to: 'thanks', port: 'received' }, { from: 'paid', to: 'end', port: 'timeout' }, { from: 'thanks', to: 'end' }]
    );
    const a = await h.runtime.start(d, { invoice: 'INV-1' }, { tenantId: T });
    const b = await h.runtime.start(d, { invoice: 'INV-2' }, { tenantId: T });
    await h.runtime.drain();
    expect((await h.runtime.emit('invoice.paid', { invoiceId: 'INV-9', amount: 1 }, { tenantId: T })).resumed).toEqual([]);
    expect((await h.runtime.emit('invoice.paid', { invoiceId: 'INV-1', amount: 412 }, { tenantId: 'tenant_b' })).resumed).toEqual([]);
    expect((await h.runtime.emit('invoice.paid', { invoiceId: 'INV-1', amount: 412 }, { tenantId: T })).resumed).toEqual([a.id]);
    await h.settle();
    expect((await h.runtime.get(T, a.id))!.steps.thanks.output).toEqual({ name: 'x', value: 412 });
    expect((await h.runtime.get(T, b.id))!.steps.paid.port).toBe('timeout');
  });

  it('keeps a paused run’s place across a wait that ends while paused (RUN-16)', async () => {
    const h = createTestRuntime();
    const d = wf([manual, { id: 'pause', type: 'logic.delay', settings: { amount: 1, unit: 'hours' } }, end]);
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.drain();
    await h.runtime.pause(T, r.id);
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('paused');
    await h.runtime.resume(T, r.id);
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('succeeded');
  });

  it('cancels a waiting run, and its wake-up does nothing', async () => {
    const h = createTestRuntime();
    const d = wf([manual, { id: 'pause', type: 'logic.delay', settings: { amount: 1, unit: 'hours' } }, end]);
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.drain();
    await h.runtime.cancel(T, r.id);
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.status).toBe('cancelled');
    expect(done.steps.end).toBeUndefined();
  });

  it('refuses a wait longer than the limit (RUN-37)', async () => {
    const h = createTestRuntime();
    const d = wf([manual, { id: 'pause', type: 'logic.delay', settings: { amount: 40, unit: 'days' } }, end]);
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!).toMatchObject({ status: 'failed', error: { code: 'limit.wait' } });
  });
});

describe('For each (FLW-06)', () => {
  const loop = (onItemError = 'stop', items = '{{start.items}}') =>
    wf(
      [
        manual,
        { id: 'each', type: 'logic.loop', settings: { items, onItemError } },
        { id: 'check', type: 'logic.filter', settings: { conditions: [{ left: '{{item}}', op: 'neq', right: 'skip' }] } },
        { id: 'work', type: 'http.request', settings: { url: 'https://x.example/{{item}}?i={{index}}' } },
        { id: 'after', type: 'util.set', settings: { name: 'n', value: '{{each.count}}' } },
        end,
      ],
      [
        { from: 'start', to: 'each' },
        { from: 'each', to: 'check', port: 'each' },
        { from: 'check', to: 'work' },
        { from: 'each', to: 'after', port: 'done' },
        { from: 'after', to: 'end' },
      ]
    );

  it('runs the body once per item, then continues from Done', async () => {
    const urls: string[] = [];
    const keys: string[] = [];
    const h = createTestRuntime({
      handlers: {
        'http.request': (ctx) => {
          if (String(ctx.settings.url).includes('bad')) throw new FatalError('nope');
          urls.push(String(ctx.settings.url));
          keys.push(ctx.idempotencyKey);
          return { output: { url: ctx.settings.url } };
        },
      },
    });
    const r = await h.runtime.start(loop('continue'), { items: ['a', 'skip', 'bad', 'b'] }, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.status).toBe('succeeded');
    expect(urls).toEqual(['https://x.example/a?i=0', 'https://x.example/b?i=3']);
    expect(new Set(keys).size).toBe(2);
    expect(done.steps.each.output).toMatchObject({ count: 4, failed: 1 });
    expect((done.steps.each.iterations ?? []).map((x) => x.status)).toEqual(['succeeded', 'succeeded', 'failed', 'succeeded']);
    expect(done.steps.after.output).toEqual({ name: 'n', value: 4 });
  });

  it('stops at a failed item by default', async () => {
    const h = createTestRuntime({ handlers: { 'http.request': () => { throw new FatalError('nope'); } } });
    const r = await h.runtime.start(loop(), { items: ['a', 'b'] }, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('failed');
  });

  it('refuses more items than the cap', async () => {
    const h = createTestRuntime({ limits: { loopItems: 3 }, handlers: { 'http.request': () => ({ output: {} }) } });
    const r = await h.runtime.start(loop(), { items: [1, 2, 3, 4] }, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.error?.code).toBe('limit.loopItems');
  });

  it('goes straight to Done for an empty list', async () => {
    const h = createTestRuntime();
    const r = await h.runtime.start(loop(), { items: [] }, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.steps.after.output).toEqual({ name: 'n', value: 0 });
  });
});

describe('limits and data', () => {
  it('stops a run at the step limit (RUN-37)', async () => {
    const h = createTestRuntime({ limits: { stepsPerRun: 3 } });
    const items = Array.from({ length: 5 }, (_, i) => i);
    const d = wf(
      [manual, { id: 'each', type: 'logic.loop', settings: { items: '{{start.items}}' } }, { id: 'v', type: 'util.set', settings: { name: 'x', value: '{{item}}' } }, end],
      [{ from: 'start', to: 'each' }, { from: 'each', to: 'v', port: 'each' }, { from: 'each', to: 'end', port: 'done' }]
    );
    const r = await h.runtime.start(d, { items }, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.error?.code).toBe('limit.steps');
  });

  it('stores a large output by reference and reads it back for later steps (RUN-36)', async () => {
    const h = createTestRuntime({
      limits: { inlineOutputBytes: 1000 },
      handlers: { 'http.request': () => ({ output: { body: 'x'.repeat(5000), n: 7 } }) },
    });
    const d = wf([manual, { id: 'call', type: 'http.request', settings: { url: 'https://x.example' } }, { id: 'v', type: 'util.set', settings: { name: 'n', value: '{{call.n}}' } }, end]);
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.steps.call.outputRef).toBeTruthy();
    expect(done.steps.call.output).toBeUndefined();
    expect(done.steps.v.output).toEqual({ name: 'n', value: 7 });
  });

  it('times out a run over its active time (RUN-18)', async () => {
    const h = createTestRuntime({ limits: { activeSeconds: 1 } });
    const slow: StepHandler = () => {
      h.clock.advance(2000);
      return { output: {} };
    };
    const d = wf([manual, { id: 'a', type: 'http.request', settings: { url: 'https://x' } }, { id: 'b', type: 'http.request', settings: { url: 'https://x' } }, end]);
    const r = await createTestRuntime({ clock: h.clock, storage: h.storage, queue: h.queue, limits: { activeSeconds: 1 }, handlers: { 'http.request': slow } }).runtime.start(d, {}, { tenantId: T });
    const h2 = createTestRuntime({ clock: h.clock, storage: h.storage, queue: h.queue, limits: { activeSeconds: 1 }, handlers: { 'http.request': slow } });
    await h2.settle();
    expect((await h2.runtime.get(T, r.id))!).toMatchObject({ status: 'timed_out', error: { code: 'limit.activeTime' } });
  });

  it('redacts secrets from the run, its events and errors (TEN-07)', async () => {
    // A made-up Stripe key, split so GitHub's secret scanning doesn't take it for a real one.
    const SECRET = 'sk_' + 'live_9f8e7d6c5b4a';
    const h = createTestRuntime({
      credentials: fakeCredentials({ secrets: { [T]: { API_KEY: SECRET } } }),
      handlers: {
        'http.request': (ctx) => {
          ctx.log.info(`calling with ${String(ctx.settings.headers)}`);
          throw new FatalError(`401 for ${String(ctx.settings.headers)}`);
        },
      },
    });
    const d = wf([manual, { id: 'call', type: 'http.request', settings: { url: 'https://x.example', headers: 'Authorization: Bearer {{secrets.API_KEY}}' } }, end]);
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    const everything = JSON.stringify([await h.storage.getRun(T, r.id), await h.runtime.events(T, r.id)]);
    expect(everything).not.toContain(SECRET);
    expect(everything).toContain('••••••');
  });

  it('keeps tenants apart (TEN-01)', async () => {
    const h = createTestRuntime();
    const r = await h.runtime.start(wf([manual, end]), {}, { tenantId: T });
    expect(await h.runtime.get('tenant_b', r.id)).toBeNull();
    await expect(h.runtime.cancel('tenant_b', r.id)).rejects.toThrow();
  });
});

describe('test runs (TST-03, TST-06)', () => {
  it('returns sample output for outside steps in dry runs, and uses pins', async () => {
    const http = vi.fn();
    const h = createTestRuntime({ handlers: { 'http.request': http } });
    const d = wf([
      manual,
      { id: 'call', type: 'http.request', settings: { url: 'https://x.example' } },
      { id: 'mail', type: 'email.send', settings: { to: 'a@b.c', subject: 'Hi', body: 'x' } },
      { id: 'v', type: 'util.set', settings: { name: 's', value: '{{call.status}}-{{mail.messageId}}' } },
      end,
    ]);
    const run = await h.runtime.test(d, {}, { tenantId: T, pins: { mail: { messageId: 'pinned' } } });
    expect(http).not.toHaveBeenCalled();
    expect(run).toMatchObject({ status: 'succeeded', mode: 'test', testMode: 'dry' });
    expect(run.steps.v.output).toEqual({ name: 's', value: '200-pinned' });
    expect(run.steps.mail.pinned).toBe(true);
    expect(await h.runtime.usage(T)).toMatchObject({ production: 0, test: 1 });
  });
});

describe('activation, schedules and events (VER-09, RUN-19 to RUN-21)', () => {
  const scheduled = (cron = '0 9 * * *') => wf([{ id: 'tick', type: 'trigger.schedule', settings: { cron, timezone: 'Europe/London' } }, end], undefined, { id: 'wf_daily' });

  it('starts one run per tick, however many workers check', async () => {
    const h = createTestRuntime();
    h.clock.set('2026-01-05T08:00:00Z');
    await h.runtime.activate(scheduled(), { tenantId: T });
    const other = createTestRuntime({ clock: h.clock, storage: h.storage, queue: h.queue });
    h.clock.set('2026-01-05T09:00:30Z');
    await Promise.all([h.runtime.runSchedules(), other.runtime.runSchedules(), h.runtime.runSchedules()]);
    expect(await h.runtime.usage(T)).toMatchObject({ production: 1, test: 0 });
    const [run] = (await h.runtime.list(T)).items;
    expect(run.input).toMatchObject({ firedAt: '2026-01-05T09:00:00.000Z', timezone: 'Europe/London' });
  });

  it('runs once for missed ticks by default, and reports the rest (RUN-20)', async () => {
    const h = createTestRuntime();
    h.clock.set('2026-01-05T08:00:00Z');
    await h.runtime.activate(scheduled(), { tenantId: T });
    const missed: RunEvent[] = [];
    h.runtime.on('schedule.missed', (e) => missed.push(e));
    h.clock.set('2026-01-08T10:00:00Z');
    await h.runtime.runSchedules();
    await new Promise((r) => setTimeout(r, 0));
    expect(await h.runtime.usage(T)).toMatchObject({ production: 1, test: 0 });
    expect(missed).toHaveLength(3);
  });

  it('stops when deactivated', async () => {
    const h = createTestRuntime();
    h.clock.set('2026-01-05T08:00:00Z');
    await h.runtime.activate(scheduled(), { tenantId: T });
    await h.runtime.deactivate(T, 'wf_daily');
    h.clock.set('2026-01-06T10:00:00Z');
    await h.runtime.runSchedules();
    expect(await h.runtime.usage(T)).toMatchObject({ production: 0, test: 0 });
  });

  it('starts active workflows listening for an app event (CAT-05)', async () => {
    const h = createTestRuntime();
    const d = wf([{ id: 'event', type: 'trigger.event', settings: { event: 'deal.won' } }, { id: 'v', type: 'util.set', settings: { name: 'a', value: '{{event.payload.amount}}' } }, end], undefined, { id: 'wf_won' });
    await h.runtime.activate(d, { tenantId: T });
    const { started } = await h.runtime.emit('deal.won', { amount: 24000 }, { tenantId: T });
    expect(started).toHaveLength(1);
    await h.settle();
    expect((await h.runtime.get(T, started[0].id))!.steps.v.output).toEqual({ name: 'a', value: 24000 });
    expect((await h.runtime.emit('deal.won', {}, { tenantId: 'tenant_b' })).started).toHaveLength(0);
  });

  it('starts the error path once when a run fails (RUN-29)', async () => {
    const h = createTestRuntime({ handlers: { 'http.request': () => { throw new FatalError('down'); } } });
    const alert = wf([{ id: 'failure', type: 'trigger.manual', settings: {} }, { id: 'v', type: 'util.set', settings: { name: 'e', value: '{{failure.error.message}}' } }, end], undefined, { id: 'wf_alert' });
    await h.runtime.activate(alert, { tenantId: T });
    const d = wf([manual, { id: 'call', type: 'http.request', settings: { url: 'https://x' } }, end], undefined, { settings: { errorPath: { workflowId: 'wf_alert' } } });
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    const runs = (await h.runtime.list(T, { workflowId: 'wf_alert' })).items;
    expect(runs).toHaveLength(1);
    expect(runs[0].errorPathOf).toBe(r.id);
    expect((await h.runtime.get(T, runs[0].id))!.steps.v.output).toEqual({ name: 'e', value: 'down' });
  });
});

describe('workers (RUN-08)', () => {
  it('processes jobs and stops cleanly', async () => {
    const storage = new MemoryStorage();
    const queue = new MemoryQueue();
    const { createRuntime } = await import('./engine');
    const runtime = createRuntime({ storage, queue });
    const worker = runtime.work({ concurrency: 4, pollMs: 5 });
    const runs = await Promise.all(Array.from({ length: 6 }, () => runtime.start(wf([manual, { id: 'v', type: 'util.set', settings: { name: 'a', value: '1' } }, end]), {}, { tenantId: T })));
    for (let i = 0; i < 200; i++) {
      const all = await Promise.all(runs.map((r) => runtime.get(T, r.id)));
      if (all.every((r) => r!.status === 'succeeded')) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    await worker.stop();
    expect((await Promise.all(runs.map((r) => runtime.get(T, r.id)))).map((r) => r!.status)).toEqual(Array(6).fill('succeeded'));
    expect(await runtime.health()).toMatchObject({ ok: true });
  });

  it('warns when no sweep has run for 15 minutes, or the adapters can neither sweep nor share an outbox (G-02)', async () => {
    const h = createTestRuntime();
    expect((await h.runtime.health()).warnings).toEqual([]);
    // A host that drives the runtime with drain() never sweeps by itself.
    h.clock.advance(16 * 60_000);
    await h.runtime.drain();
    expect((await h.runtime.health()).warnings.map((w) => w.code)).toEqual(['sweep.stale']);
    await h.runtime.sweep();
    expect((await h.runtime.health()).warnings).toEqual([]);
    const { createRuntime } = await import('./engine');
    // A queue that can't list a run's jobs, and no outbox.
    const queue = Object.assign(new MemoryQueue(), { jobsFor: undefined });
    const plain = createRuntime({ storage: new MemoryStorage(), queue });
    expect((await plain.health()).warnings.map((w) => w.code)).toEqual(['sweep.unsupported']);
  });

  it('reports liveness from the worker loops, and readiness from the adapters, failing when they don’t answer (G-25)', async () => {
    const { createRuntime } = await import('./engine');
    const storage = new MemoryStorage();
    const queue = new MemoryQueue();
    const runtime = createRuntime({ storage, queue });
    expect(runtime.liveness()).toMatchObject({ ok: true, workers: 0 });
    const worker = runtime.work({ pollMs: 5 });
    await new Promise((r) => setTimeout(r, 20));
    expect(runtime.liveness()).toMatchObject({ ok: true, workers: 1 });
    // A worker loop stuck on a call that never returns.
    vi.useFakeTimers({ toFake: ['Date'] });
    queue.dequeue = () => new Promise(() => undefined);
    await new Promise((r) => setTimeout(r, 20));
    vi.setSystemTime(Date.now() + 120_000);
    expect(runtime.liveness().ok).toBe(false);
    vi.useRealTimers();
    expect(await runtime.readiness()).toMatchObject({ ok: true, checks: { storage: { ok: true }, queue: { ok: true } } });
    queue.stats = async () => {
      throw new Error('connection refused');
    };
    storage.getRun = () => new Promise(() => undefined);
    const r = await runtime.readiness({ timeoutMs: 50 });
    expect(r).toMatchObject({ ok: false, checks: { queue: { ok: false, error: 'connection refused' }, storage: { ok: false, error: expect.stringContaining('50 ms') } } });
    void worker.stop({ deadlineMs: 10 });
  });
});

describe('pausing, cancelling and batching while a step runs (G-30)', () => {
  const steps = (h: ReturnType<typeof createTestRuntime>) => {
    h.runtime.registry.register({ type: 'app.slow', version: 1, label: 'Slow', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
    return wf([manual, { id: 'slow', type: 'app.slow', settings: {} }, { id: 'after', type: 'util.set', settings: { name: 'a', value: '1' } }]);
  };

  it('keeps the result of the step that was running when the run was paused, and runs it once', async () => {
    let calls = 0;
    let finish!: () => void;
    const h = createTestRuntime({ handlers: { 'app.slow': () => (calls++, new Promise((r) => (finish = () => r({ output: { done: true } })))) } });
    const d = steps(h);
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.drain({ maxJobs: 1 });
    const working = h.runtime.drain({ maxJobs: 1 });
    await new Promise((res) => setTimeout(res, 10));
    await h.runtime.pause(T, r.id, 'ops');
    finish();
    await working;
    // Regression: the pause won the save, and the step's result was thrown away to run again on resume.
    const paused = (await h.runtime.get(T, r.id))!;
    expect(paused.status).toBe('paused');
    expect(paused.steps.slow).toMatchObject({ status: 'succeeded', output: { done: true } });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('paused');
    await h.runtime.resume(T, r.id, 'ops');
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('succeeded');
    expect(calls).toBe(1);
  });

  it('stops a step running on another worker when the run is cancelled', async () => {
    let aborted = false;
    const storage = new MemoryStorage();
    const queue = new MemoryQueue();
    const { createRuntime } = await import('./engine');
    const handlers: Record<string, StepHandler> = { 'app.slow': (ctx) => new Promise((_, reject) => ctx.signal.addEventListener('abort', () => ((aborted = true), reject(new Error('stopped'))))) };
    const worker = createRuntime({ storage, queue, handlers });
    const api = createRuntime({ storage, queue });
    for (const rt of [worker, api]) rt.registry.register({ type: 'app.slow', version: 1, label: 'Slow', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
    const r = await api.start(wf([manual, { id: 'slow', type: 'app.slow', settings: {} }]), {}, { tenantId: T });
    const w = worker.work({ leaseMs: 1500, pollMs: 10, scheduleEveryMs: 1e9 });
    await new Promise((res) => setTimeout(res, 50));
    await api.cancel(T, r.id, 'ops');
    for (let i = 0; i < 150 && !aborted; i++) await new Promise((res) => setTimeout(res, 20));
    await w.stop({ deadlineMs: 100 });
    expect(aborted).toBe(true);
    expect((await api.get(T, r.id))!.status).toBe('cancelled');
    expect((await queue.stats()).leased).toBe(0);
  });

  it('lets a batch item that couldn’t be added join on its next delivery', async () => {
    const h = createTestRuntime();
    const d = wf([manual, { id: 'v', type: 'util.set', settings: { name: 'a', value: '1' } }], undefined, { settings: { flow: { batch: { size: 10, seconds: 60 } } } });
    await h.runtime.start(d, { n: 1 }, { tenantId: T, idempotencyKey: 'd1' });
    const save = h.storage.saveRun.bind(h.storage);
    let fail = true;
    h.storage.saveRun = async (...a) => {
      if (fail) {
        fail = false;
        throw new Error('connection reset');
      }
      return save(...a);
    };
    await expect(h.runtime.start(d, { n: 2 }, { tenantId: T, idempotencyKey: 'd2' })).rejects.toThrow('connection reset');
    // Regression: the item was claimed before it was added, so its next delivery counted as a repeat and was dropped.
    await h.runtime.start(d, { n: 2 }, { tenantId: T, idempotencyKey: 'd2' });
    await h.runtime.start(d, { n: 2 }, { tenantId: T, idempotencyKey: 'd2' });
    const [batch] = (await h.runtime.list(T)).items;
    expect((batch.input as { items: unknown[] }).items).toEqual([{ n: 1 }, { n: 2 }]);
  });
});

describe('retention (G-28)', () => {
  it('deletes finished runs past their age, audited per tenant, and leaves the rest', async () => {
    const audits: Array<{ tenantId: string; action: string; data?: Record<string, unknown> }> = [];
    const h = createTestRuntime({ audit: (e) => void audits.push(e) });
    const d = wf([manual, { id: 'v', type: 'util.set', settings: { name: 'a', value: '1' } }]);
    for (const t of ['t1', 't1', 't2']) await h.runtime.start(d, {}, { tenantId: t });
    await h.settle();
    h.clock.advance(40 * 86_400_000);
    const fresh = await h.runtime.start(d, {}, { tenantId: 't1' });
    await h.settle();
    expect(await h.runtime.pruneRuns({ olderThan: 30 * 86_400_000, batch: 1 })).toBe(3);
    expect((await h.runtime.list('t1')).items.map((r) => r.id)).toEqual([fresh.id]);
    expect(audits.filter((a) => a.action === 'runs.deleted').map((a) => [a.tenantId, a.data?.count])).toEqual([['t1', 2], ['t2', 1]]);
    expect(await h.runtime.prune()).toMatchObject({ counters: 0, claims: 0 });
  });
});

describe('errors', () => {
  it('are typed', () => {
    expect(new LimitError('x', 'limit.steps')).toMatchObject({ code: 'limit.steps', retryable: false });
  });

  it('are classified by shape, so another bundle’s FatalError isn’t retried', async () => {
    // Regression: each entry point bundles its own error classes, so `instanceof` missed them.
    class OtherBundleFatal extends Error {
      code = 'http.404';
      retryable = false;
    }
    let calls = 0;
    const h = createTestRuntime({ handlers: { 'http.request': () => { calls++; throw new OtherBundleFatal('404'); } } });
    const r = await h.runtime.start(wf([manual, { id: 'call', type: 'http.request', settings: { url: 'https://x' } }, end]), {}, { tenantId: T });
    await h.settle();
    expect(calls).toBe(1);
    expect((await h.runtime.get(T, r.id))!.error?.code).toBe('http.404');
  });
});
