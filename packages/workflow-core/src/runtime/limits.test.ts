/**
 * Every limit at its default value (G-15), and the run-state, template and
 * definition limits (G-13, G-14). Counters are seeded near a limit where
 * reaching it by running would take minutes; the check is the same.
 */
import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime, fakeCredentials } from '../testing';
import { createWebhookHandler, signWebhook } from './webhooks';
import { DEFAULT_LIMITS } from './limits';
import { builtInHandlers, type FetchLike } from '../steps-external';
import type { StepHandler } from './types';
import type { WorkflowDefinition, WorkflowNode } from '../format/types';

const T = 't1';
const KB = 1024;
const MB = 1024 * KB;
const manual = { id: 'start', type: 'trigger.manual', settings: { inputs: 'n' } };
const set = (id: string, value = '1') => ({ id, type: 'util.set', settings: { name: id, value } });
function wf(nodes: Array<Partial<WorkflowNode> & { id: string; type: string }>, edges?: Array<{ from: string; to: string; port?: string }>, extra: Partial<WorkflowDefinition> = {}): WorkflowDefinition {
  const ns = nodes.map((n) => ({ settings: {}, ...n })) as WorkflowNode[];
  const es = (edges ?? ns.slice(1).map((n, i) => ({ from: ns[i].id, to: n.id }))).map((e, i) => ({ id: `e${i + 1}`, ...e }));
  return { id: 'wf_limits', schemaVersion: 1, version: 1, name: 'Limits', nodes: ns, edges: es, ...extra };
}
const app = (output: () => unknown): Record<string, StepHandler> => ({ 'email.send': () => ({ output: output() }) });
const mail = (id: string) => ({ id, type: 'email.send', settings: { to: 'a@example.com', subject: 's', body: 'b' } });

/** Starts a run, changes its saved state, then runs it to the end. */
async function seeded(h: ReturnType<typeof createTestRuntime>, def: WorkflowDefinition, change: (s: { run: Record<string, unknown>; state: Record<string, unknown> }) => void, input: unknown = {}) {
  const r = await h.runtime.start(def, input, { tenantId: T });
  const s = (await h.storage.getRun(T, r.id))!;
  change(s as never);
  await h.storage.saveRun(s, []);
  await h.settle();
  return (await h.runtime.get(T, r.id))!;
}

describe('the default limits (G-15)', () => {
  it('are consistent with each other', () => {
    // A response at its limit fits in an output, with its status and headers.
    expect(DEFAULT_LIMITS.outputBytes).toBeGreaterThan(DEFAULT_LIMITS.httpResponseBytes);
    // A run can finish after its longest wait.
    expect(DEFAULT_LIMITS.totalSeconds).toBeGreaterThan(DEFAULT_LIMITS.waitSeconds);
    expect(DEFAULT_LIMITS.httpTimeoutSeconds).toBeLessThanOrEqual(DEFAULT_LIMITS.httpMaxTimeoutSeconds);
    expect(DEFAULT_LIMITS.stepTimeoutSeconds).toBeLessThanOrEqual(DEFAULT_LIMITS.httpMaxTimeoutSeconds);
    expect(DEFAULT_LIMITS.inlineOutputBytes).toBeLessThan(DEFAULT_LIMITS.outputBytes);
    // Outputs stored by reference aren't counted, so the inline ones and the payload fit many times over.
    expect(DEFAULT_LIMITS.stateBytes).toBeGreaterThan(DEFAULT_LIMITS.payloadBytes + 10 * DEFAULT_LIMITS.inlineOutputBytes);
    expect(DEFAULT_LIMITS.definitionBytes).toBeGreaterThan(DEFAULT_LIMITS.payloadBytes);
  });

  it('payloadBytes: 1,000,000 bytes of trigger payload', async () => {
    const h = createTestRuntime();
    const d = wf([manual, set('a')]);
    await expect(h.runtime.start(d, { n: 'x'.repeat(DEFAULT_LIMITS.payloadBytes) }, { tenantId: T })).rejects.toMatchObject({ code: 'limit.payload', message: expect.stringContaining('limits.payloadBytes') });
    expect((await h.runtime.start(d, { n: 'x'.repeat(DEFAULT_LIMITS.payloadBytes - 100) }, { tenantId: T })).status).toBe('queued');
  });

  it('inlineOutputBytes and outputBytes: 256 KB inline, 12 MB by reference, then limit.output', async () => {
    let size = 0;
    const h = createTestRuntime({ handlers: app(() => ({ text: 'x'.repeat(size) })) });
    const d = wf([manual, mail('m')]);
    const go = async (n: number) => {
      size = n;
      const r = await h.runtime.start(d, {}, { tenantId: T });
      await h.settle();
      return (await h.runtime.get(T, r.id))!;
    };
    expect((await go(DEFAULT_LIMITS.inlineOutputBytes - 100)).steps.m.output).toBeDefined();
    const byRef = await go(DEFAULT_LIMITS.inlineOutputBytes + 100);
    expect(byRef.steps.m.outputRef).toBeTruthy();
    expect((await go(DEFAULT_LIMITS.httpResponseBytes)).status).toBe('succeeded');
    expect((await go(DEFAULT_LIMITS.outputBytes)).error).toMatchObject({ code: 'limit.output', message: expect.stringContaining('limits.outputBytes') });
  });

  it('stepsPerRun: 500 steps, naming the limit and how to raise it — the For each question stays the founder’s (question 6)', async () => {
    const h = createTestRuntime();
    const d = wf([manual, set('a'), set('b')]);
    const ok = await seeded(h, d, (s) => void (s.state.executed = DEFAULT_LIMITS.stepsPerRun - 2));
    expect(ok.status).toBe('succeeded');
    const over = await seeded(h, d, (s) => void (s.state.executed = DEFAULT_LIMITS.stepsPerRun - 1));
    expect(over.error).toMatchObject({ code: 'limit.steps', nodeId: 'b' });
    expect(over.error!.message).toContain('limits.stepsPerRun');
    expect(over.error!.message).toContain('countLoopIterations');
    // A For each of 1,000 items, at the default For each cap, goes past it with every pass counted…
    const each = wf([manual, { id: 'each', type: 'logic.loop', settings: { items: '{{start.items}}' } }, set('x')], [{ from: 'start', to: 'each' }, { from: 'each', to: 'x', port: 'each' }]);
    const counted = createTestRuntime();
    const items = Array.from({ length: DEFAULT_LIMITS.loopItems }, (_, i) => i);
    const r1 = await counted.runtime.start(each, { items }, { tenantId: T });
    await counted.settle();
    expect((await counted.runtime.get(T, r1.id))!.error?.code).toBe('limit.steps');
    // …and fits once later passes count toward loopStepsPerRun.
    const apart = createTestRuntime({ limits: { countLoopIterations: false } });
    const r2 = await apart.runtime.start(each, { items }, { tenantId: T });
    await apart.settle();
    expect((await apart.runtime.get(T, r2.id))!.status).toBe('succeeded');
  }, 60_000);

  it('loopStepsPerRun: 50,000 later-pass steps, when they don’t count toward stepsPerRun', async () => {
    const h = createTestRuntime({ limits: { countLoopIterations: false } });
    const each = wf([manual, { id: 'each', type: 'logic.loop', settings: { items: '{{[1, 2, 3]}}' } }, set('x')], [{ from: 'start', to: 'each' }, { from: 'each', to: 'x', port: 'each' }]);
    expect((await seeded(h, each, (s) => void (s.state.loopExecuted = DEFAULT_LIMITS.loopStepsPerRun - 2))).status).toBe('succeeded');
    const over = await seeded(h, each, (s) => void (s.state.loopExecuted = DEFAULT_LIMITS.loopStepsPerRun - 1));
    expect(over.error).toMatchObject({ code: 'limit.loopSteps', message: expect.stringContaining('limits.loopStepsPerRun') });
  });

  it('loopItems: 1,000 items in a For each', async () => {
    const h = createTestRuntime({ limits: { countLoopIterations: false } });
    const each = wf([manual, { id: 'each', type: 'logic.loop', settings: { items: '{{start.items}}' } }, set('x')], [{ from: 'start', to: 'each' }, { from: 'each', to: 'x', port: 'each' }]);
    const items = (n: number) => ({ items: Array.from({ length: n }, (_, i) => i) });
    const over = await h.runtime.start(each, items(DEFAULT_LIMITS.loopItems + 1), { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, over.id))!.error).toMatchObject({ code: 'limit.loopItems', message: expect.stringContaining('limits.loopItems') });
    const at = await h.runtime.start(each, items(DEFAULT_LIMITS.loopItems), { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, at.id))!.status).toBe('succeeded');
  }, 60_000);

  it('activeSeconds and totalSeconds: 15 minutes running, 31 days in all', async () => {
    const h = createTestRuntime();
    const d = wf([manual, set('a')]);
    const active = await seeded(h, d, (s) => void (s.run.activeMs = DEFAULT_LIMITS.activeSeconds * 1000 + 1));
    expect(active).toMatchObject({ status: 'timed_out', error: { code: 'limit.activeTime', message: expect.stringContaining('limits.activeSeconds') } });
    const total = await seeded(h, d, (s) => void (s.run.startedAt = new Date(h.clock.now() - DEFAULT_LIMITS.totalSeconds * 1000 - 1000).toISOString()));
    expect(total).toMatchObject({ status: 'timed_out', error: { code: 'limit.totalTime', message: expect.stringContaining('limits.totalSeconds') } });
    // The longest wait, then a step, finishes inside the total.
    const wait = wf([manual, { id: 'd', type: 'logic.delay', settings: { amount: 30, unit: 'days' } }, set('a')]);
    const r = await h.runtime.start(wait, {}, { tenantId: T });
    await h.settle(40 * 86_400_000);
    expect((await h.runtime.get(T, r.id))!.status).toBe('succeeded');
  });

  it('waitSeconds: a wait of 30 days at most', async () => {
    const h = createTestRuntime();
    const over = wf([manual, { id: 'd', type: 'logic.delay', settings: { amount: 30 * 24 + 1, unit: 'hours' } }, set('a')]);
    const r = await h.runtime.start(over, {}, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.error).toMatchObject({ code: 'limit.wait', message: expect.stringContaining('limits.waitSeconds') });
  });

  it('stepTimeoutSeconds, httpTimeoutSeconds and httpMaxTimeoutSeconds: 60 s a step, 30 s an HTTP request, 300 s at most', async () => {
    vi.useFakeTimers();
    try {
      const seen: number[] = [];
      const abortedAt: Record<string, number> = {};
      const slow: FetchLike = (url, init) => {
        const called = Date.now();
        return new Promise((_, reject) => init.signal?.addEventListener('abort', () => ((abortedAt[new URL(url).pathname] = Date.now() - called), reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))));
      };
      const h = createTestRuntime({
        limits: { retries: 0 },
        handlers: {
          ...builtInHandlers({ fetch: slow }),
          'email.send': (ctx) => {
            const called = Date.now();
            return new Promise((_, reject) => ctx.signal.addEventListener('abort', () => (seen.push(Date.now() - called), reject(new Error('aborted')))));
          },
        },
      });
      const step = await h.runtime.start(wf([manual, mail('m')]), {}, { tenantId: T });
      const http = await h.runtime.start(wf([manual, { id: 'h', type: 'http.request', settings: { url: 'https://api.example.com/default' } }]), {}, { tenantId: T });
      const capped = await h.runtime.start(wf([manual, { id: 'h', type: 'http.request', settings: { url: 'https://api.example.com/capped' }, options: { timeout: 900 } }]), {}, { tenantId: T });
      const drained = h.runtime.drain();
      for (let i = 0; i < 30; i++) await vi.advanceTimersByTimeAsync(20_000);
      await drained;
      const timeOf = async (id: string) => (await h.runtime.get(T, id))!;
      expect((await timeOf(step.id)).error?.code).toBe('step.timeout');
      expect(seen[0]).toBe(DEFAULT_LIMITS.stepTimeoutSeconds * 1000);
      expect((await timeOf(http.id)).error?.code).toBe('step.timeout');
      expect((await timeOf(capped.id)).error?.code).toBe('step.timeout');
      expect(abortedAt['/default']).toBe(DEFAULT_LIMITS.httpTimeoutSeconds * 1000);
      expect(abortedAt['/capped']).toBe(DEFAULT_LIMITS.httpMaxTimeoutSeconds * 1000);
    } finally {
      vi.useRealTimers();
    }
  });

  it('httpResponseBytes: 10 MB of response', async () => {
    const body = (n: number): FetchLike => async () => new Response('x'.repeat(n), { headers: { 'content-type': 'text/plain' } });
    for (const [n, ok] of [[DEFAULT_LIMITS.httpResponseBytes, true], [DEFAULT_LIMITS.httpResponseBytes + 1, false]] as const) {
      const h = createTestRuntime({ handlers: builtInHandlers({ fetch: body(n) }) });
      const r = await h.runtime.start(wf([manual, { id: 'h', type: 'http.request', settings: { url: 'https://api.example.com' } }]), {}, { tenantId: T });
      await h.settle();
      const done = (await h.runtime.get(T, r.id))!;
      if (ok) expect(done.status).toBe('succeeded');
      else expect(done.error).toMatchObject({ code: 'limit.response', message: expect.stringContaining('limits.httpResponseBytes') });
    }
  });

  it('retries: 3 more attempts of a step that fails with a retryable error', async () => {
    let tries = 0;
    const h = createTestRuntime({ handlers: { 'email.send': () => (tries++, Promise.reject(Object.assign(new Error('busy'), { retryable: true }))) } });
    const r = await h.runtime.start(wf([manual, mail('m')]), {}, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('failed');
    expect(tries).toBe(DEFAULT_LIMITS.retries + 1);
  });

  it('webhookToleranceSeconds: a signature 300 s old at most', async () => {
    const SECRET = 'whsec_' + btoa('a-very-secret-key-123');
    const credentials = fakeCredentials({});
    credentials.secret = async () => SECRET;
    const h = createTestRuntime({ credentials });
    await h.runtime.activate(wf([{ id: 'hook', type: 'trigger.webhook', settings: { path: '/in', auth: 'hmac', method: 'POST' } }, set('a')], undefined, { id: 'wf_hook' }), { tenantId: T });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock });
    const send = async (id: string, age: number) => {
      const ts = Math.floor(h.clock.now() / 1000) - age;
      return handle({ tenantId: T, workflowId: 'wf_hook', method: 'POST', headers: { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': await signWebhook(SECRET, id, ts, '{}') }, body: '{}' });
    };
    expect((await send('m1', DEFAULT_LIMITS.webhookToleranceSeconds - 5)).status).toBe(202);
    expect((await send('m2', DEFAULT_LIMITS.webhookToleranceSeconds + 5)).status).toBe(401);
  });

  it('subworkflowDepth: workflows that run workflows, 5 deep', async () => {
    const self = wf([manual, { id: 'again', type: 'flow.subworkflow', settings: { workflow: 'wf_self', version: 'active', wait: true } }], undefined, { id: 'wf_self', version: 1 });
    const h = createTestRuntime();
    await h.runtime.activate(self, { tenantId: T });
    const r = await h.runtime.start(self, {}, { tenantId: T });
    await h.settle();
    const runs = (await h.runtime.list(T)).items;
    expect(runs).toHaveLength(DEFAULT_LIMITS.subworkflowDepth + 1);
    expect(runs.some((x) => x.error?.code === 'limit.depth' && x.error.message.includes('limits.subworkflowDepth'))).toBe(true);
    expect((await h.runtime.get(T, r.id))!.status).toBe('failed');
  });
});

describe('run state (G-13)', () => {
  it('fails the step that would take the run over stateBytes, keeping its output out of the run', async () => {
    // An inline output is saved three times — the step's data, its record, the run's output — so 300 KB a step.
    const h = createTestRuntime({ limits: { stateBytes: 650 * KB }, handlers: app(() => ({ text: 'x'.repeat(100 * KB) })) });
    const r = await h.runtime.start(wf([manual, mail('a'), mail('b'), mail('c')]), {}, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.error).toMatchObject({ code: 'limit.state', nodeId: 'c', message: expect.stringContaining('limits.stateBytes') });
    expect(done.steps.c.output).toBeUndefined();
    expect(JSON.stringify((await h.storage.getRun(T, r.id))!).length).toBeLessThan(650 * KB);
  });

  it('stops a For each whose results would outgrow the run', async () => {
    const h = createTestRuntime({ limits: { stateBytes: 300 * KB, countLoopIterations: false }, handlers: app(() => ({ text: 'x'.repeat(10 * KB) })) });
    const each = wf([manual, { id: 'each', type: 'logic.loop', settings: { items: '{{start.items}}' } }, mail('x')], [{ from: 'start', to: 'each' }, { from: 'each', to: 'x', port: 'each' }]);
    const r = await h.runtime.start(each, { items: Array.from({ length: 100 }, (_, i) => i) }, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.error).toMatchObject({ code: 'limit.state', nodeId: 'each' });
  });

  it('keeps a finished loop’s results once, by reference past the inline cap, with each item’s status on its record', async () => {
    const h = createTestRuntime({ limits: { countLoopIterations: false }, handlers: app(() => ({ text: 'x'.repeat(2 * KB) })) });
    const each = wf([manual, { id: 'each', type: 'logic.loop', settings: { items: '{{start.items}}' } }, mail('x'), set('after', '{{each.count}}')], [{ from: 'start', to: 'each' }, { from: 'each', to: 'x', port: 'each' }, { from: 'each', to: 'after', port: 'done' }]);
    const r = await h.runtime.start(each, { items: Array.from({ length: 300 }, (_, i) => i) }, { tenantId: T });
    await h.settle();
    const stored = (await h.storage.getRun(T, r.id))!;
    expect(stored.run.status).toBe('succeeded');
    expect(stored.run.steps.each.outputRef).toBeTruthy();
    expect(stored.run.steps.each.iterations).toHaveLength(300);
    expect(stored.run.steps.each.iterations![0]).toEqual({ index: 0, status: 'succeeded' });
    expect(stored.run.steps.after.output).toEqual({ name: 'after', value: 300 });
    // Once: 600 KB of results, not three copies.
    expect(JSON.stringify(stored).length).toBeLessThan(100 * KB);
  });

  it('loads only the large outputs a step’s settings read', async () => {
    const h = createTestRuntime({ handlers: app(() => ({ text: 'x'.repeat(300 * KB) })) });
    const reads: string[] = [];
    const getBlob = h.storage.getBlob.bind(h.storage);
    h.storage.getBlob = async (tenant, ref) => (reads.push(ref), getBlob(tenant, ref));
    const r = await h.runtime.start(wf([manual, mail('big'), set('other'), set('reads', '{{len(big.text)}}')]), {}, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, r.id))!;
    expect(done.steps.reads.output).toEqual({ name: 'reads', value: 300 * KB });
    // `other` didn't read it; `reads` did, once.
    expect(reads).toHaveLength(1);
  });
});

describe('templates and definitions (G-14)', () => {
  const grow = 'replace(replace(replace(replace(replace("aaaaaaaaaa","a","aaaaaaaaaa"),"a","aaaaaaaaaa"),"a","aaaaaaaaaa"),"a","aaaaaaaaaa"),"a",concat("aaaaaaaa",""))';

  it('stops a step’s templates at renderMs, all together, at the default limits', async () => {
    const h = createTestRuntime();
    // Each expression well inside its own 100 ms; 400 of them far past the step's second.
    const slow = Array(2000).fill(`{{len(${grow})}}`).join(',');
    const r = await h.runtime.start(wf([manual, set('a', slow)]), {}, { tenantId: T });
    const started = performance.now();
    await h.settle();
    expect(performance.now() - started).toBeLessThan(DEFAULT_LIMITS.renderMs * 3);
    expect((await h.runtime.get(T, r.id))!.error).toMatchObject({ code: 'step.template', nodeId: 'a', message: expect.stringContaining(`took longer than ${DEFAULT_LIMITS.renderMs} ms`) });
  }, 30_000);

  it('refuses a definition over definitionBytes before reading it', async () => {
    const h = createTestRuntime();
    const big = wf([manual, set('a', 'x'.repeat(DEFAULT_LIMITS.definitionBytes))]);
    await expect(h.runtime.start(big, {}, { tenantId: T })).rejects.toMatchObject({ code: 'limit.definition', message: expect.stringContaining('limits.definitionBytes') });
    await expect(h.runtime.activate(big, { tenantId: T })).rejects.toMatchObject({ code: 'limit.definition' });
    expect((await h.runtime.start(wf([manual, set('a', 'x'.repeat(MB))]), {}, { tenantId: T })).status).toBe('queued');
  });
});
