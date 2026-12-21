/**
 * Flow control (milestone 2): Repeat loops (FLW-16), parallel branches and
 * joins (FLW-14), sub-workflows (FLW-15), approval rules (FLW-12), business
 * calendars (FLW-13), responding to the caller (RUN-24) and throttles,
 * debounce, batching and priority (RUN-35).
 */
import { describe, it, expect } from 'vitest';
import { createTestRuntime, FakeClock, memoryGit } from '../testing';
import { addTime } from '../format/calendar';
import { diffDefinitions } from '../format/diff';
import { promote } from '../format/environments';
import { pushToGit, pullFromGit, stableJson } from '../git';
import { createWebhookHandler } from './webhooks';
import { fakeCredentials } from '../testing';
import { validate } from '../format/validate';
import { migrate } from '../format/migrate';
import type { RunEvent } from './types';
import type { WorkflowDefinition, WorkflowNode, WorkflowEdge } from '../format/types';

const T = 'tenant_a';

/** A workflow from a list of steps, connected in order unless edges are given. */
function wf(nodes: Array<Partial<WorkflowNode> & { id: string; type: string }>, edges?: Array<Omit<WorkflowEdge, 'id'>>, extra: Partial<WorkflowDefinition> = {}): WorkflowDefinition {
  const ns = nodes.map((n) => ({ settings: {}, ...n })) as WorkflowNode[];
  const es = (edges ?? ns.slice(1).map((n, i) => ({ from: ns[i].id, to: n.id }))).map((e, i) => ({ id: `e${i + 1}`, ...e }));
  return { id: 'wf_test', schemaVersion: 1, version: 1, name: 'Test', nodes: ns, edges: es, ...extra };
}
const manual = { id: 'start', type: 'trigger.manual', settings: { inputs: 'n' } };
const types = (events: RunEvent[]) => events.map((e) => `${e.type}${e.nodeId ? `:${e.nodeId}` : ''}`);
const codes = (d: unknown) => validate(d).issues.map((i) => i.code);

/* --------------------------------- FLW-16 --------------------------------- */

/** start → Repeat → (bump vars.n) → back; Repeat Done → after. */
function counter(settings: Record<string, unknown>) {
  return wf(
    [
      manual,
      { id: 'again', type: 'logic.while', settings: { mode: 'while', logic: 'all', conditions: [{ left: '{{vars.n ?? 0}}', op: 'lt', right: '3' }], cap: 100, ...settings } },
      { id: 'bump', type: 'util.set', settings: { name: 'n', value: '{{(vars.n ?? 0) + 1}}' } },
      { id: 'after', type: 'util.transform', settings: { mapping: 'n: {{vars.n}}\npasses: {{again.count}}' } },
    ],
    [
      { from: 'start', to: 'again' },
      { from: 'again', to: 'bump', port: 'each' },
      { from: 'again', to: 'after', port: 'done' },
    ]
  );
}

describe('Repeat: while and until loops (FLW-16)', () => {
  it('repeats its body while the conditions match, then continues on Done', async () => {
    const h = createTestRuntime();
    const run = await h.runtime.start(counter({}), {}, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, run.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.after.output).toEqual({ n: 3, passes: 3 });
    expect(done.steps.again).toMatchObject({ status: 'succeeded', port: 'done', output: { count: 3, capped: false, failed: 0 } });
    const ev = types(await h.runtime.events(T, run.id));
    expect(ev.filter((e) => e === 'loop.item:again')).toHaveLength(3);
    expect(ev.filter((e) => e === 'step.started:again')).toHaveLength(1);
  });

  it('checks a while before the first pass, and an until after it', async () => {
    const h = createTestRuntime();
    const never = [{ left: '1', op: 'eq', right: '2' }];
    const w = await h.runtime.test(counter({ conditions: never }), {}, { tenantId: T });
    expect(w.steps.again.output).toMatchObject({ count: 0 });
    expect(w.steps.bump).toBeUndefined();
    // Until: runs once, then stops as soon as the conditions match.
    const u = await h.runtime.test(counter({ mode: 'until', conditions: [{ left: '{{vars.n}}', op: 'gte', right: '2' }] }), {}, { tenantId: T });
    expect(u.steps.after.output).toEqual({ n: 2, passes: 2 });
    const once = await h.runtime.test(counter({ mode: 'until', conditions: [{ left: '1', op: 'eq', right: '1' }] }), {}, { tenantId: T });
    expect(once.steps.after.output).toEqual({ n: 1, passes: 1 });
  });

  it('never runs past its cap: it fails the step, or continues on Done when asked', async () => {
    const h = createTestRuntime();
    const forever = [{ left: '1', op: 'eq', right: '1' }];
    const failed = await h.runtime.test(counter({ conditions: forever, cap: 4 }), {}, { tenantId: T });
    expect(failed.status).toBe('failed');
    expect(failed.error).toMatchObject({ nodeId: 'again', code: 'limit.loopPasses' });
    expect(failed.steps.again.status).toBe('failed');
    const capped = await h.runtime.test(counter({ conditions: forever, cap: 4, atCap: 'done' }), {}, { tenantId: T });
    expect(capped.status).toBe('succeeded');
    expect(capped.steps.after.output).toEqual({ n: 4, passes: 4 });
    expect(capped.steps.again.output).toMatchObject({ capped: true });
    // The runtime's loopItems is the ceiling whatever the cap says.
    const low = createTestRuntime({ limits: { loopItems: 2 } });
    const r = await low.runtime.test(counter({ conditions: forever, cap: 1000 }), {}, { tenantId: T });
    expect(r.error?.code).toBe('limit.loopPasses');
  });

  it('gives the body {{index}}, the pass from 0, and ends a pass on a Filter', async () => {
    const h = createTestRuntime();
    const d = wf(
      [
        manual,
        { id: 'again', type: 'logic.while', settings: { mode: 'until', logic: 'all', conditions: [{ left: '{{index}}', op: 'gte', right: '9' }], cap: 3, atCap: 'done' } },
        { id: 'odd', type: 'logic.filter', settings: { logic: 'all', conditions: [{ left: '{{index % 2}}', op: 'eq', right: '1' }] } },
        { id: 'keep', type: 'util.set', settings: { name: 'last', value: '{{index}}' } },
      ],
      [
        { from: 'start', to: 'again' },
        { from: 'again', to: 'odd', port: 'each' },
        { from: 'odd', to: 'keep' },
      ]
    );
    const run = await h.runtime.test(d, {}, { tenantId: T });
    expect(run.status).toBe('succeeded');
    expect(run.steps.again.output).toMatchObject({ count: 3, capped: true });
    expect((run.steps.again.output as { results: unknown[] }).results).toHaveLength(3);
    expect(run.steps.keep.output).toEqual({ name: 'last', value: 1 });
  });

  it('counts every pass toward stepsPerRun by default, or only the first when configured', async () => {
    const forever = { conditions: [{ left: '1', op: 'eq', right: '1' }], cap: 50, atCap: 'done' };
    const strict = createTestRuntime({ limits: { stepsPerRun: 10 } });
    const a = await strict.runtime.test(counter(forever), {}, { tenantId: T });
    expect(a.error?.code).toBe('limit.steps');
    const loose = createTestRuntime({ limits: { stepsPerRun: 10, countLoopIterations: false } });
    const b = await loose.runtime.test(counter(forever), {}, { tenantId: T });
    expect(b.status).toBe('succeeded');
    expect(b.steps.again.output).toMatchObject({ count: 50 });
    // Later passes still have a budget of their own.
    const capped = createTestRuntime({ limits: { stepsPerRun: 10, countLoopIterations: false, loopStepsPerRun: 20 } });
    const c = await capped.runtime.test(counter(forever), {}, { tenantId: T });
    expect(c.error?.code).toBe('limit.loopSteps');
  });

  it('validates a Repeat: a body, no loop inside it, and {{item}} only in a For each', () => {
    const d = counter({});
    expect(validate(d).ok).toBe(true);
    expect(codes(wf([manual, { id: 'again', type: 'logic.while', settings: { conditions: [{ left: '1', op: 'eq', right: '1' }], cap: 3 } }]))).toContain('loop.body');
    const item = counter({});
    item.nodes[2].settings.value = '{{item}}';
    expect(validate(item).issues.find((i) => i.code === 'ref.loop')?.message).toMatch(/Repeat has \{\{index\}\}/);
    const nested = wf(
      [manual, { id: 'outer', type: 'logic.while', settings: { conditions: [{ left: '1', op: 'eq', right: '1' }], cap: 3 } }, { id: 'inner', type: 'logic.loop', settings: { items: '{{start.n}}' } }, { id: 'x', type: 'util.set', settings: { name: 'a', value: '1' } }],
      [
        { from: 'start', to: 'outer' },
        { from: 'outer', to: 'inner', port: 'each' },
        { from: 'inner', to: 'x', port: 'each' },
      ]
    );
    expect(codes(nested)).toContain('loop.nested');
    expect(codes(counter({ cap: 5000 }))).toContain('field.range');
  });

  it('lists whileLoops in requires, so an older runtime refuses it', () => {
    expect(migrate(counter({})).definition.requires).toEqual(['whileLoops']);
  });
});

/* --------------------------------- FLW-14 --------------------------------- */

/** start → a and b at once; each sets a variable; both → join (mode) → after. */
function forked(mode: 'all' | 'first', a: Array<Partial<WorkflowNode> & { id: string; type: string }> = [], b: Array<Partial<WorkflowNode> & { id: string; type: string }> = []) {
  const left = [{ id: 'a1', type: 'util.set', settings: { name: 'a', value: 'A' } }, ...a];
  const right = [{ id: 'b1', type: 'util.set', settings: { name: 'b', value: 'B' } }, { id: 'b2', type: 'util.set', settings: { name: 'b2', value: 'B2' } }, ...b];
  const chain = (list: Array<{ id: string }>) => list.slice(1).map((n, i) => ({ from: list[i].id, to: n.id }));
  return wf(
    [manual, ...left, ...right, { id: 'meet', type: 'logic.merge', settings: { mode } }, { id: 'after', type: 'util.transform', settings: { mapping: 'a: {{vars.a}}\nb: {{vars.b2}}\nfrom: {{meet.from}}' } }],
    [
      { from: 'start', to: 'a1' },
      { from: 'start', to: 'b1' },
      ...chain(left),
      ...chain(right),
      { from: left[left.length - 1].id, to: 'meet' },
      { from: right[right.length - 1].id, to: 'meet' },
      { from: 'meet', to: 'after' },
    ]
  );
}

describe('parallel branches and joins (FLW-14)', () => {
  it('runs two connections from one output as branches that take turns, and joins them when every branch arrives', async () => {
    const h = createTestRuntime();
    const run = await h.runtime.start(forked('all'), {}, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, run.id))!;
    expect(done.status).toBe('succeeded');
    // The last branch to arrive carries the run on.
    expect(done.steps.after.output).toEqual({ a: 'A', b: 'B2', from: 'b2' });
    expect(done.steps.meet.output).toEqual({ from: 'b2', joined: ['a1', 'b2'] });
    const ev = types(await h.runtime.events(T, run.id));
    // The branches interleave: b1 runs before a's branch reaches the Merge.
    expect(ev.indexOf('step.succeeded:b1')).toBeLessThan(ev.indexOf('step.succeeded:meet'));
    expect(ev.filter((e) => e.startsWith('branch.started'))).toEqual(['branch.started:a1', 'branch.started:b1']);
    expect(ev.filter((e) => e === 'step.started:meet')).toHaveLength(1);
    expect(ev.filter((e) => e === 'step.started:after')).toHaveLength(1);
    expect(migrate(forked('all')).definition.requires).toEqual(['parallelBranches']);
  });

  it('continues with the first branch at a Merge set to “first”, and ends the later ones there', async () => {
    const h = createTestRuntime();
    const run = await h.runtime.test(forked('first'), {}, { tenantId: T });
    expect(run.status).toBe('succeeded');
    expect(run.steps.after.output).toMatchObject({ from: 'a1' });
    const ev = types(await h.runtime.events(T, run.id));
    expect(ev.filter((e) => e === 'step.started:after')).toHaveLength(1);
    expect(ev).toContain('branch.ended:meet');
  });

  it('lets a branch wait for an approval while the other goes on, and waits only when every branch waits', async () => {
    const h = createTestRuntime();
    const d = forked('all', [{ id: 'ok', type: 'approval.request', settings: { approver: 'boss', message: 'Go?' } }]);
    d.edges = d.edges.map((e) => (e.from === 'ok' ? { ...e, port: 'approved' } : e));
    const run = await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.drain();
    let r = (await h.runtime.get(T, run.id))!;
    // b's branch finished and is at the Merge; a's waits for the approval.
    expect(r.status).toBe('waiting');
    expect(r.steps.b2.status).toBe('succeeded');
    expect(r.waiting).toMatchObject({ nodeId: 'ok', kind: 'approval' });
    expect(r.waits).toHaveLength(1);
    await h.runtime.decide(T, run.id, 'approved', { by: 'boss' });
    await h.settle();
    r = (await h.runtime.get(T, run.id))!;
    expect(r.status).toBe('succeeded');
    expect(r.waits).toBeUndefined();
    expect(r.steps.meet.output).toMatchObject({ joined: ['b2', 'ok'] });
  });

  it('holds two approvals at once, finds each by its token, and asks which one to decide by run ID', async () => {
    const h = createTestRuntime();
    const tokens = { get okA() { return h.tokenFor('okA'); }, get okB() { return h.tokenFor('okB'); } };
    const d = forked('all', [{ id: 'okA', type: 'approval.request', settings: { approver: 'ann' } }], [{ id: 'okB', type: 'approval.request', settings: { approver: 'bob' } }]);
    d.edges = d.edges.map((e) => (e.from.startsWith('ok') ? { ...e, port: 'approved' } : e));
    const run = await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.drain();
    await new Promise((r) => setTimeout(r, 0));
    const r = (await h.runtime.get(T, run.id))!;
    expect(r.status).toBe('waiting');
    expect(r.waits?.map((w) => w.nodeId).sort()).toEqual(['okA', 'okB']);
    await expect(h.runtime.decide(T, run.id, 'approved', 'host')).rejects.toThrow(/more than one approval/);
    await h.runtime.resumeWait(tokens.okB, { decision: 'approved', by: 'bob' });
    await h.runtime.decide(T, run.id, 'approved', { by: 'ann', nodeId: 'okA' });
    await h.settle();
    const done = (await h.runtime.get(T, run.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.okA.output).toMatchObject({ by: 'ann' });
    expect(done.steps.okB.output).toMatchObject({ by: 'bob' });
  });

  it('keeps a branch’s step when another branch’s wait ends while it runs', async () => {
    let calls = 0;
    let runId = '';
    const h = createTestRuntime({
      handlers: {
        'app.slow': async () => {
          calls++;
          // The approval in the other branch is decided while this step runs.
          await h.runtime.decide(T, runId, 'approved', { by: 'boss' });
          return { output: { ok: true } };
        },
      },
    });
    h.runtime.registry.register({ type: 'app.slow', version: 1, label: 'Slow', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
    const d = wf(
      [manual, { id: 'ok', type: 'approval.request', settings: { approver: 'boss' } }, { id: 'slow', type: 'app.slow', settings: {} }, { id: 'both', type: 'logic.merge', settings: { mode: 'all' } }],
      [
        { from: 'start', to: 'ok' },
        { from: 'start', to: 'slow' },
        { from: 'ok', to: 'both', port: 'approved' },
        { from: 'slow', to: 'both' },
      ]
    );
    const run = await h.runtime.start(d, {}, { tenantId: T });
    runId = run.id;
    await h.settle();
    const done = (await h.runtime.get(T, run.id))!;
    expect(done.status).toBe('succeeded');
    expect(calls).toBe(1);
    expect(done.steps.both.output).toMatchObject({ joined: expect.arrayContaining(['ok', 'slow']) });
  });

  it('doesn’t wait at a Merge for a branch that can no longer reach it', async () => {
    const h = createTestRuntime();
    // b's branch takes If's false output, which leads nowhere.
    const d = forked('all', [], [{ id: 'gate', type: 'logic.if', settings: { logic: 'all', conditions: [{ left: '1', op: 'eq', right: '2' }] } }]);
    d.edges = d.edges.map((e) => (e.from === 'gate' ? { ...e, port: 'true' } : e));
    const run = await h.runtime.test(d, {}, { tenantId: T });
    expect(run.status).toBe('succeeded');
    expect(run.steps.meet.output).toMatchObject({ joined: ['a1'] });
    expect(run.steps.after.status).toBe('succeeded');
  });

  it('ends only its branch at a Filter, and fails the whole run when a branch fails', async () => {
    const h = createTestRuntime();
    const filtered = forked('all', [{ id: 'f', type: 'logic.filter', settings: { logic: 'all', conditions: [{ left: '1', op: 'eq', right: '2' }] } }]);
    const r1 = await h.runtime.test(filtered, {}, { tenantId: T });
    expect(r1.status).toBe('succeeded');
    expect(r1.steps.meet.output).toMatchObject({ joined: ['b2'] });
    const failing = forked('all', [{ id: 'boom', type: 'util.set', settings: { name: '1bad', value: 'x' } }]);
    const r2 = await h.runtime.test(failing, {}, { tenantId: T });
    expect(r2.status).toBe('failed');
    expect(r2.steps.after).toBeUndefined();
  });

  it('lets the other branches run during one branch’s retry backoff', async () => {
    let tries = 0;
    const h = createTestRuntime({
      handlers: {
        'app.flaky': () => {
          if (tries++ === 0) throw Object.assign(new Error('busy'), { retryable: true });
          return { output: {} };
        },
      },
    });
    h.runtime.registry.register({ type: 'app.flaky', version: 1, label: 'Flaky', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
    const d = forked('all', [{ id: 'flaky', type: 'app.flaky', settings: {} }]);
    const run = await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.drain();
    // Without moving the clock, b's branch finished; a's waits out its backoff.
    let r = (await h.runtime.get(T, run.id))!;
    expect(r.steps.b2.status).toBe('succeeded');
    expect(r.status).toBe('running');
    await h.settle();
    r = (await h.runtime.get(T, run.id))!;
    expect(r.status).toBe('succeeded');
    expect(tries).toBe(2);
  });

  it('refuses to hold parallel waits on a storage adapter that can’t find them', async () => {
    const h = createTestRuntime();
    Object.defineProperty(h.storage, 'multipleWaits', { value: false });
    const d = forked('all', [{ id: 'ok', type: 'approval.request', settings: { approver: 'boss' } }]);
    d.edges = d.edges.map((e) => (e.from === 'ok' ? { ...e, port: 'approved' } : e));
    const run = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, run.id))!.error).toMatchObject({ nodeId: 'ok', code: 'parallel.waits' });
  });

  it('refuses parallel branches inside a loop', () => {
    expect(codes(counter({}))).not.toContain('parallel.loop');
    const d = counter({});
    d.nodes.push({ id: 'twin', type: 'util.set', settings: { name: 'x', value: '1' } });
    d.edges.push({ id: 'e9', from: 'again', to: 'twin', port: 'each' });
    expect(codes(d)).toContain('parallel.loop');
  });

  it('refuses parallel branches that meet at a step that isn’t a Merge, which would run it once for each (G-08)', async () => {
    const set = (id: string) => ({ id, type: 'util.set', settings: { name: id, value: '1' } });
    // Regression: t→a, t→b, a→c, b→c validated, and c ran twice with one idempotency key.
    const meet = wf([manual, set('a'), set('b'), set('c')], [{ from: 'start', to: 'a' }, { from: 'start', to: 'b' }, { from: 'a', to: 'c' }, { from: 'b', to: 'c' }]);
    expect(validate(meet).issues.filter((i) => i.code === 'parallel.join').map((i) => i.nodeId)).toEqual(['c']);
    await expect(createTestRuntime().runtime.start(meet, {}, { tenantId: T })).rejects.toMatchObject({ name: 'InvalidDefinitionError' });
    // A branch that forks again and merges its own branches still meets the other one at c.
    const nested = wf(
      [manual, set('a'), set('b'), set('x'), set('y'), { id: 'm', type: 'logic.merge', settings: { mode: 'all' } }, set('c')],
      [{ from: 'start', to: 'a' }, { from: 'start', to: 'b' }, { from: 'a', to: 'x' }, { from: 'a', to: 'y' }, { from: 'x', to: 'm' }, { from: 'y', to: 'm' }, { from: 'm', to: 'c' }, { from: 'b', to: 'c' }]
    );
    expect(codes(nested)).toContain('parallel.join');
    // Through a Merge, and where only one of two exclusive paths can arrive, the step runs once.
    const merged = wf([manual, set('a'), set('b'), { id: 'm', type: 'logic.merge', settings: { mode: 'first' } }, set('c')], [{ from: 'start', to: 'a' }, { from: 'start', to: 'b' }, { from: 'a', to: 'm' }, { from: 'b', to: 'm' }, { from: 'm', to: 'c' }]);
    expect(codes(merged)).not.toContain('parallel.join');
    const exclusive = wf(
      [manual, { id: 'if', type: 'logic.if', settings: { conditions: [{ left: '{{start.n}}', op: 'eq', right: '1' }] } }, set('a'), set('b'), set('c')],
      [{ from: 'start', to: 'if' }, { from: 'if', to: 'a', port: 'true' }, { from: 'if', to: 'b', port: 'false' }, { from: 'a', to: 'c' }, { from: 'b', to: 'c' }]
    );
    expect(codes(exclusive)).not.toContain('parallel.join');
  });

  it('fails a run whose parallel branches reach a step a second time, where validate() can’t see it, rather than run the step again (G-08)', async () => {
    const set = (id: string) => ({ id, type: 'util.set', settings: { name: id, value: '1' } });
    // a forks to the Merge and to an If; the If's No path skips the Merge, so c can be reached twice.
    const sneaky = wf(
      [manual, set('a'), set('b'), { id: 'if', type: 'logic.if', settings: { conditions: [{ left: '{{start.n}}', op: 'eq', right: '1' }] } }, { id: 'm', type: 'logic.merge', settings: { mode: 'first' } }, set('c')],
      [{ from: 'start', to: 'a' }, { from: 'start', to: 'b' }, { from: 'a', to: 'm' }, { from: 'a', to: 'if' }, { from: 'if', to: 'm', port: 'true' }, { from: 'if', to: 'c', port: 'false' }, { from: 'b', to: 'm' }, { from: 'm', to: 'c' }]
    );
    expect(codes(sneaky)).not.toContain('parallel.join');
    const h = createTestRuntime();
    const run = await h.runtime.start(sneaky, { n: '2' }, { tenantId: T });
    await h.settle();
    const r = (await h.runtime.get(T, run.id))!;
    expect(r.status).toBe('failed');
    expect(r.error).toMatchObject({ nodeId: 'c', code: 'parallel.join' });
    expect((await h.runtime.events(T, run.id)).filter((e) => e.type === 'step.started' && e.nodeId === 'c')).toHaveLength(1);
    // Loops, retries and a retried run still run their steps again.
    const loop = wf(
      [manual, { id: 'each', type: 'logic.loop', settings: { items: '{{[1, 2, 3]}}' } }, set('x')],
      [{ from: 'start', to: 'each' }, { from: 'each', to: 'x', port: 'each' }]
    );
    const l = await h.runtime.start(loop, {}, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, l.id))!.status).toBe('succeeded');
  });
});

/* --------------------------------- FLW-15 --------------------------------- */

/** A child workflow: greets its input after an optional delay; `fail` makes it fail. */
function child(version: number, o: { delay?: boolean; hours?: number; fail?: boolean; word?: string } = {}) {
  const steps: Array<Partial<WorkflowNode> & { id: string; type: string }> = [{ id: 'start', type: 'trigger.manual', settings: { inputs: 'name' } }];
  if (o.delay) steps.push({ id: 'pause', type: 'logic.delay', settings: { amount: o.hours ?? 1, unit: 'hours' } });
  if (o.fail) steps.push({ id: 'boom', type: 'util.set', settings: { name: '1bad', value: 'x' } });
  steps.push({ id: 'greet', type: 'util.transform', settings: { mapping: `greeting: ${o.word ?? 'Hi'} {{start.name}}` } });
  return wf(steps, undefined, { id: 'wf_child', version });
}
/** A parent: runs wf_child with the given settings, then copies its greeting. */
function parent(settings: Record<string, unknown> = {}, extra: Array<Omit<WorkflowEdge, 'id'>> = []) {
  return wf(
    [
      manual,
      { id: 'call', type: 'flow.subworkflow', settings: { workflow: 'wf_child', version: 'active', input: 'name: {{start.n}}', timeout: 24, wait: true, ...settings } },
      { id: 'copy', type: 'util.set', settings: { name: 'greeting', value: '{{call.output.greeting}}' } },
      ...(extra.length ? [{ id: 'oops', type: 'util.set', settings: { name: 'failed', value: '{{call.error.code}}' } }] : []),
    ],
    [{ from: 'start', to: 'call' }, { from: 'call', to: 'copy' }, ...extra],
    { id: 'wf_parent' }
  );
}

describe('Run workflow: sub-workflows (FLW-15)', () => {
  it('runs another workflow with an input, waits for it, and continues with its output', async () => {
    const h = createTestRuntime();
    await h.runtime.activate(child(1), { tenantId: T });
    const run = await h.runtime.start(parent(), { n: 'Ada' }, { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, run.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.copy.output).toEqual({ name: 'greeting', value: 'Hi Ada' });
    const childId = done.steps.call.childRunId!;
    expect(done.steps.call.output).toMatchObject({ runId: childId, status: 'succeeded', version: 1 });
    const c = (await h.runtime.get(T, childId))!;
    expect(c.parent).toEqual({ runId: run.id, nodeId: 'call', depth: 1 });
    expect(c.input).toEqual({ name: 'Ada' });
    expect(migrate(parent()).definition.requires).toEqual(['subworkflows']);
  });

  it('keeps the run it started on the version chosen, whatever is published meanwhile', async () => {
    const h = createTestRuntime();
    await h.runtime.activate(child(1, { delay: true }), { tenantId: T });
    const run = await h.runtime.start(parent(), { n: 'Ada' }, { tenantId: T });
    await h.runtime.drain();
    expect((await h.runtime.get(T, run.id))!.waiting).toMatchObject({ kind: 'workflow', nodeId: 'call' });
    await h.runtime.activate(child(2, { word: 'Hello' }), { tenantId: T });
    await h.settle();
    const done = (await h.runtime.get(T, run.id))!;
    expect(done.steps.copy.output).toEqual({ name: 'greeting', value: 'Hi Ada' });
    expect(done.steps.call.output).toMatchObject({ version: 1 });
  });

  it('runs a version by number through loadWorkflow, and fails clearly when it isn’t there', async () => {
    const versions = new Map([[1, child(1)], [2, child(2, { word: 'Hello' })]]);
    const h = createTestRuntime({ loadWorkflow: (_t, id, v) => (id === 'wf_child' && v !== 'active' ? versions.get(v) : null) });
    const r = await h.runtime.test(parent({ version: '2' }), { n: 'Bo' }, { tenantId: T });
    expect(r.steps.copy.output).toEqual({ name: 'greeting', value: 'Hello Bo' });
    const missing = await h.runtime.test(parent({ version: '7' }), { n: 'Bo' }, { tenantId: T });
    expect(missing.error).toMatchObject({ nodeId: 'call', code: 'subworkflow.missing' });
    const plain = createTestRuntime();
    const none = await plain.runtime.test(parent(), { n: 'Bo' }, { tenantId: T });
    expect(none.error?.code).toBe('subworkflow.missing');
  });

  it('fails the step when the other workflow fails, which the step’s error output can catch', async () => {
    const h = createTestRuntime();
    await h.runtime.activate(child(1, { fail: true }), { tenantId: T });
    const failed = await h.runtime.start(parent(), { n: 'Ada' }, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, failed.id))!.error).toMatchObject({ nodeId: 'call', code: 'subworkflow.failed' });
    const caught = await h.runtime.start(parent({}, [{ from: 'call', to: 'oops', port: 'error' }]), { n: 'Ada' }, { tenantId: T });
    await h.settle();
    const r = (await h.runtime.get(T, caught.id))!;
    expect(r.status).toBe('succeeded');
    expect(r.steps.oops.output).toEqual({ name: 'failed', value: 'subworkflow.failed' });
  });

  it('gives up after its timeout and stops the other run; cancelling the run stops it too', async () => {
    const h = createTestRuntime();
    await h.runtime.activate(child(1, { delay: true, hours: 3 }), { tenantId: T });
    const slow = await h.runtime.start(parent({ timeout: 1 }), { n: 'Ada' }, { tenantId: T });
    await h.settle();
    const r = (await h.runtime.get(T, slow.id))!;
    expect(r.error?.code).toBe('subworkflow.timeout');
    expect((await h.runtime.get(T, r.steps.call.childRunId!))!.status).toBe('cancelled');
    const other = await h.runtime.start(parent(), { n: 'Ada' }, { tenantId: T });
    await h.runtime.drain();
    await h.runtime.cancel(T, other.id);
    const c = (await h.runtime.get(T, (await h.runtime.get(T, other.id))!.steps.call.childRunId!))!;
    expect(c.status).toBe('cancelled');
  });

  it('starts without waiting when asked, and stops workflows that call each other too deep', async () => {
    const h = createTestRuntime();
    await h.runtime.activate(child(1, { delay: true }), { tenantId: T });
    const fire = await h.runtime.test(parent({ wait: false }), { n: 'Ada' }, { tenantId: T });
    expect(fire.steps.call.output).toMatchObject({ status: 'started' });
    // A workflow that runs itself.
    const self = wf([manual, { id: 'again', type: 'flow.subworkflow', settings: { workflow: 'wf_self', version: 'active', wait: true } }], undefined, { id: 'wf_self', version: 1 });
    await h.runtime.activate(self, { tenantId: T });
    const deep = await h.runtime.start(self, {}, { tenantId: T });
    await h.settle();
    const failed = (await h.runtime.list(T, { workflowId: 'wf_self', status: 'failed' })).items;
    expect(failed.find((r) => r.error?.code === 'limit.depth')?.parent?.depth).toBe(5);
    expect((await h.runtime.get(T, deep.id))!.error?.code).toBe('subworkflow.failed');
  });

  it('runs the other workflow as a test, at once, in a test run', async () => {
    const h = createTestRuntime();
    await h.runtime.activate(child(1, { delay: true }), { tenantId: T });
    const run = await h.runtime.test(parent(), { n: 'Ada' }, { tenantId: T });
    expect(run.status).toBe('succeeded');
    const c = (await h.runtime.get(T, run.steps.call.childRunId!))!;
    expect(c.mode).toBe('test');
    expect(c.parent?.runId).toBe(run.id);
  });

  it('validates the version', () => {
    expect(codes(parent({ version: 'latest' }))).toContain('field.type');
    expect(codes(parent({ version: '3' }))).not.toContain('field.type');
  });
});

/* --------------------------------- FLW-12 --------------------------------- */

/** start → approval (with rule settings) → approved: yes / rejected: no / expired: late. */
function approval(settings: Record<string, unknown>) {
  return wf(
    [
      manual,
      { id: 'ok', type: 'approval.request', settings: { approver: 'ann', message: 'Spend?', timeout: 48, ...settings } },
      { id: 'yes', type: 'util.set', settings: { name: 'r', value: 'yes' } },
      { id: 'no', type: 'util.set', settings: { name: 'r', value: 'no' } },
      { id: 'late', type: 'util.set', settings: { name: 'r', value: 'late' } },
    ],
    [
      { from: 'start', to: 'ok' },
      { from: 'ok', to: 'yes', port: 'approved' },
      { from: 'ok', to: 'no', port: 'rejected' },
      { from: 'ok', to: 'late', port: 'expired' },
    ]
  );
}

/** Starts an approval run, collecting its approval events, and each token sent, by approver (G-17). */
async function requested(h: ReturnType<typeof createTestRuntime>, settings: Record<string, unknown>) {
  const live: Array<{ type: string; data: Record<string, unknown> }> = [];
  h.runtime.on('*', (e) => void (e.type.startsWith('approval.') && live.push({ type: e.type, data: e.data ?? {} })));
  const run = await h.runtime.start(approval(settings), {}, { tenantId: T });
  await h.runtime.drain();
  await new Promise((r) => setTimeout(r, 0));
  const tokens = () => Object.assign({}, ...h.approvals.map((d) => Object.fromEntries(d.to.map((t) => [t.approver, t.token])))) as Record<string, string>;
  return { run, live, tokens };
}
const result = async (h: ReturnType<typeof createTestRuntime>, id: string) => {
  await h.settle();
  return (await h.runtime.get(T, id))!;
};

describe('approval rules (FLW-12)', () => {
  it('decides on every approver approving, with a token per approver, and records each vote', async () => {
    const h = createTestRuntime();
    const { run, tokens } = await requested(h, { approvers: 'bob\ncat', rule: 'all' });
    expect(Object.keys(tokens()).sort()).toEqual(['ann', 'bob', 'cat']);
    await h.runtime.resumeWait(tokens().bob, { decision: 'approved' });
    await h.runtime.decide(T, run.id, 'approved', { by: 'ann' });
    let r = (await h.runtime.get(T, run.id))!;
    expect(r.status).toBe('waiting');
    expect(r.waiting?.votes?.map((v) => v.by)).toEqual(['bob', 'ann']);
    // A used token, and a second vote by the same approver, are refused.
    await expect(h.runtime.resumeWait(tokens().bob, { decision: 'approved' })).rejects.toThrow();
    await expect(h.runtime.decide(T, run.id, 'approved', { by: 'ann' })).rejects.toThrow(/already decided/);
    await expect(h.runtime.decide(T, run.id, 'approved', { by: 'mallory' })).rejects.toThrow(/isn’t one of this request’s approvers/);
    await h.runtime.resumeWait(tokens().cat, { decision: 'approved', comment: 'fine' });
    r = await result(h, run.id);
    expect(r.steps.yes.status).toBe('succeeded');
    expect(r.steps.ok.output).toMatchObject({ decision: 'approved', by: 'cat', comment: 'fine' });
    expect((r.steps.ok.output as { votes: unknown[] }).votes).toHaveLength(3);
    const ev = types(await h.runtime.events(T, run.id));
    expect(ev.filter((e) => e === 'approval.voted:ok')).toHaveLength(3);
    expect(ev.filter((e) => e === 'approval.decided:ok')).toHaveLength(1);
    expect(migrate(approval({ rule: 'all', approvers: 'bob' })).definition.requires).toEqual(['approvalRules']);
  });

  it('rejects an “every approver” request on the first rejection', async () => {
    const h = createTestRuntime();
    const { run, tokens } = await requested(h, { approvers: 'bob', rule: 'all' });
    await h.runtime.resumeWait(tokens().bob, { decision: 'rejected' });
    expect((await result(h, run.id)).steps.no.status).toBe('succeeded');
  });

  it('decides on N of M: approved at N approvals, rejected once N can no longer be reached', async () => {
    const h = createTestRuntime();
    const a = await requested(h, { approvers: 'bob\ncat', rule: 'count', required: 2 });
    await h.runtime.decide(T, a.run.id, 'rejected', { by: 'ann' });
    expect((await h.runtime.get(T, a.run.id))!.status).toBe('waiting');
    await h.runtime.decide(T, a.run.id, 'approved', { by: 'bob' });
    await h.runtime.decide(T, a.run.id, 'approved', { by: 'cat' });
    expect((await result(h, a.run.id)).steps.yes.status).toBe('succeeded');
    const b = await requested(h, { approvers: 'bob\ncat', rule: 'count', required: 2 });
    await h.runtime.decide(T, b.run.id, 'rejected', { by: 'ann' });
    await h.runtime.decide(T, b.run.id, 'rejected', { by: 'cat' });
    expect((await result(h, b.run.id)).steps.no.status).toBe('succeeded');
  });

  it('keeps “any one approver” as before: the first decision decides', async () => {
    const h = createTestRuntime();
    const { run, tokens } = await requested(h, { approvers: 'bob' });
    await h.runtime.resumeWait(tokens().bob, { decision: 'approved', by: 'bob' });
    const r = await result(h, run.id);
    expect(r.steps.ok.output).toMatchObject({ decision: 'approved', by: 'bob' });
  });

  it('reminds the approvers who haven’t decided with new tokens, until it expires', async () => {
    const h = createTestRuntime();
    const { run, live, tokens } = await requested(h, { approvers: 'bob', rule: 'all', remindEvery: 10, timeout: 25 });
    await h.runtime.decide(T, run.id, 'approved', { by: 'ann' });
    const first = tokens().bob;
    h.clock.advance(10 * 3_600_000);
    await h.runtime.drain();
    await new Promise((r) => setTimeout(r, 0));
    const reminded = live.filter((e) => e.type === 'approval.reminded');
    expect(reminded).toHaveLength(1);
    expect(reminded[0].data.pending).toEqual(['bob']);
    const fresh = h.approvals.find((d) => d.kind === 'reminded')!.to.find((t) => t.approver === 'bob')!.token;
    expect(fresh).not.toBe(first);
    // Either of bob's tokens works, once.
    await h.runtime.resumeWait(fresh, { decision: 'approved' });
    expect((await result(h, run.id)).steps.yes.status).toBe('succeeded');
    const ignored = await requested(h, { remindEvery: 10, timeout: 25 });
    await h.settle();
    expect(live.filter((e) => e.type === 'approval.reminded').length).toBe(3);
    expect((await h.runtime.get(T, ignored.run.id))!.steps.late.status).toBe('succeeded');
  });

  it('escalates to someone who can then decide alone', async () => {
    const h = createTestRuntime();
    const { run, live } = await requested(h, { approvers: 'bob', rule: 'all', escalateAfter: 24, escalateTo: 'dir' });
    await h.runtime.decide(T, run.id, 'approved', { by: 'ann' });
    h.clock.advance(24 * 3_600_000);
    await h.runtime.drain();
    await new Promise((r) => setTimeout(r, 0));
    const esc = live.find((e) => e.type === 'approval.escalated')!;
    expect(esc.data.to).toBe('dir');
    await h.runtime.resumeWait(h.approvals.find((d) => d.kind === 'escalated')!.to.find((t) => t.approver === 'dir')!.token, { decision: 'rejected', comment: 'No budget' });
    const r = await result(h, run.id);
    expect(r.steps.no.status).toBe('succeeded');
    expect(r.steps.ok.output).toMatchObject({ by: 'dir', comment: 'No budget' });
  });

  it('validates the rule', () => {
    expect(codes(approval({ approvers: 'bob', rule: 'count', required: 3 }))).toContain('approval.rule');
    expect(codes(approval({ approvers: 'bob', rule: 'count', required: 2 }))).not.toContain('approval.rule');
    expect(validate(approval({ escalateAfter: 4 })).issues.find((i) => i.field === 'escalateTo')?.code).toBe('field.required');
    expect(migrate(approval({ rule: 'any', required: 2 })).definition.requires).toBeUndefined();
  });
});

/* --------------------------------- FLW-13 --------------------------------- */


describe('business calendars (FLW-13)', () => {
  const london = (s: string) => new Date(`${s}+00:00`);
  it('counts working days and hours, skipping nights, weekends and holidays', () => {
    // Friday 15:00 + 2 working days = Tuesday 15:00.
    expect(addTime(london('2026-10-30T15:00:00'), 2, 'workingDays', undefined, 'UTC').toISOString()).toBe('2026-11-03T15:00:00.000Z');
    // 3 working hours from Friday 16:00: one on Friday, two on Monday.
    expect(addTime(london('2026-10-30T16:00:00'), 3, 'workingHours', undefined, 'UTC').toISOString()).toBe('2026-11-02T11:00:00.000Z');
    // From Saturday, the clock starts on Monday morning.
    expect(addTime(london('2026-10-31T10:00:00'), 1, 'workingHours', undefined, 'UTC').toISOString()).toBe('2026-11-02T10:00:00.000Z');
    // A holiday on the Monday pushes it to Tuesday.
    expect(addTime(london('2026-10-30T15:00:00'), 2, 'workingDays', { holidays: ['2026-11-02'] }, 'UTC').toISOString()).toBe('2026-11-04T15:00:00.000Z');
    // Own days and hours, in the calendar's time zone: Sun–Thu 08:00–16:00 in Dubai (UTC+4).
    expect(addTime(new Date('2026-10-29T11:00:00Z'), 4, 'workingHours', { timezone: 'Asia/Dubai', days: [7, 1, 2, 3, 4], hours: { start: '08:00', end: '16:00' } }).toISOString()).toBe('2026-11-01T07:00:00.000Z');
    // Plain units are plain.
    expect(addTime(new Date('2026-10-31T10:00:00Z'), 2, 'days', undefined).toISOString()).toBe('2026-11-02T10:00:00.000Z');
    // A fixed start, inside the 4,000 days of holidays: from today the search would outrun them.
    expect(() => addTime(new Date('2026-01-01T09:00:00Z'), 1, 'workingHours', { days: [1], holidays: Array.from({ length: 4000 }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)) })).toThrow(/no working time/);
  });

  it('counts across a daylight-saving change in the calendar’s time zone', () => {
    // London leaves summer time on Sunday 25 October 2026: Friday 15:00 BST + 2 working days = Tuesday 15:00 GMT.
    expect(addTime(new Date('2026-10-23T14:00:00Z'), 2, 'workingDays', { timezone: 'Europe/London' }).toISOString()).toBe('2026-10-27T15:00:00.000Z');
  });

  it('expires a 2-working-day approval started on Friday afternoon on Tuesday afternoon', async () => {
    const clock = new FakeClock(Date.parse('2026-10-30T15:00:00Z'));
    const h = createTestRuntime({ clock });
    const d = approval({ timeout: 2, timeoutUnit: 'workingDays' });
    d.settings = { timezone: 'Europe/London', calendar: { holidays: ['2026-12-25'] } };
    expect(migrate(d).definition.requires).toEqual(['businessCalendars']);
    const run = await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.drain();
    expect((await h.runtime.get(T, run.id))!.waiting?.deadline).toBe('2026-11-03T15:00:00.000Z');
    await h.settle();
    const r = (await h.runtime.get(T, run.id))!;
    expect(r.steps.late.status).toBe('succeeded');
    expect(r.endedAt).toBe('2026-11-03T15:00:00.000Z');
  });

  it('delays in working hours, with a calendar the host keeps by name', async () => {
    const clock = new FakeClock(Date.parse('2026-10-30T16:30:00Z'));
    const h = createTestRuntime({ clock, calendars: (_t, name) => (name === 'ops' ? { hours: { start: '08:00', end: '17:00' } } : null) });
    const d = wf([manual, { id: 'pause', type: 'logic.delay', settings: { amount: 1, unit: 'workingHours' } }, { id: 'go', type: 'util.set', settings: { name: 'x', value: '1' } }], undefined, { settings: { calendar: 'ops' } });
    const run = await h.runtime.start(d, {}, { tenantId: T });
    await h.runtime.drain();
    expect((await h.runtime.get(T, run.id))!.waiting?.resumeAt).toBe('2026-11-02T08:30:00.000Z');
    const missing = await h.runtime.test({ ...d, settings: { calendar: 'nope' } }, {}, { tenantId: T });
    expect(missing.error).toMatchObject({ nodeId: 'pause', code: 'calendar.missing' });
  });

  it('validates a calendar', () => {
    const bad = (calendar: unknown) => validate({ ...counter({}), settings: { calendar } }).issues.filter((i) => i.code === 'calendar.invalid').map((i) => i.message);
    expect(bad({ days: [1, 2, 3], hours: { start: '09:30', end: '17:00' }, holidays: ['2026-12-25'], timezone: 'Europe/Paris' })).toEqual([]);
    expect(bad('uk-office')).toEqual([]);
    expect(bad({ days: [0, 8] })).toHaveLength(1);
    expect(bad({ hours: { start: '18:00', end: '09:00' } })[0]).toMatch(/end after/);
    expect(bad({ holidays: ['25/12/2026'] })).toHaveLength(1);
    expect(bad({ timezone: 'Mars/Olympus' })).toHaveLength(1);
    expect(bad(7)).toHaveLength(1);
  });
});

/* --------------------------------- RUN-24 --------------------------------- */

/** A webhook that answers with `reply`'s output; `gate` decides whether the run reaches it. */
function answering(settings: Record<string, unknown>, gate = '1') {
  return wf(
    [
      { id: 'hook', type: 'trigger.webhook', settings: { method: 'POST', path: '/quote', auth: 'token', respond: 'step', respondStep: 'reply', respondTimeout: 2, ...settings } },
      { id: 'gate', type: 'logic.if', settings: { logic: 'all', conditions: [{ left: gate, op: 'eq', right: '1' }] } },
      { id: 'reply', type: 'util.transform', settings: { mapping: 'price: {{hook.body.qty * 3}}\ncurrency: EUR' } },
      { id: 'later', type: 'logic.delay', settings: { amount: 1, unit: 'hours' } },
    ],
    [
      { from: 'hook', to: 'gate' },
      { from: 'gate', to: 'reply', port: 'true' },
      { from: 'reply', to: 'later' },
    ],
    { id: 'wf_quote' }
  );
}

describe('respond to the caller (RUN-24)', () => {
  async function setup(def: WorkflowDefinition) {
    const h = createTestRuntime();
    await h.runtime.activate(def, { tenantId: T });
    const credentials = fakeCredentials({ secrets: { [T]: { 'webhook:wf_quote': 'tok' } } });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials, clock: h.clock, pollMs: 5 });
    // Workers keep running steps while the request waits.
    let working = true;
    const worker = (async () => {
      while (working) {
        await h.runtime.drain();
        await new Promise((r) => setTimeout(r, 2));
      }
    })();
    const call = async (body: unknown) => {
      try {
        return await handle({ tenantId: T, workflowId: 'wf_quote', method: 'POST', headers: { 'content-type': 'application/json', 'x-webhook-token': 'tok' }, body: JSON.stringify(body) });
      } finally {
        working = false;
        await worker;
      }
    };
    return { h, call };
  }

  it('answers with the chosen step’s output once it has run, while the run goes on', async () => {
    const { h, call } = await setup(answering({}));
    const res = await call({ qty: 4 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ price: 12, currency: 'EUR' });
    const runId = res.headers!['x-kw-run-id'];
    expect((await h.runtime.get(T, runId))!.status).toBe('waiting');
    expect(migrate(answering({})).definition.requires).toEqual(['respondToCaller']);
  });

  it('answers with the run’s status when it ends without the step, and 202 when time runs out', async () => {
    const skipped = await setup(answering({}, '2'));
    expect(await skipped.call({ qty: 1 })).toMatchObject({ status: 200, body: { status: 'skipped' } });
    // Nothing runs steps here, so the request gives up after its timeout.
    const h = createTestRuntime();
    await h.runtime.activate(answering({ respondTimeout: 1 }), { tenantId: T });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials: fakeCredentials({ secrets: { [T]: { 'webhook:wf_quote': 'tok' } } }), pollMs: 50 });
    const started = Date.now();
    const res = await handle({ tenantId: T, workflowId: 'wf_quote', method: 'POST', headers: { 'content-type': 'application/json', 'x-webhook-token': 'tok' }, body: '{}' });
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ timedOut: true, runId: expect.any(String) });
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);
  });

  it('answers 500, without the error’s details, when the run fails first', async () => {
    const d = answering({});
    d.nodes[2] = { id: 'reply', type: 'util.set', settings: { name: '1bad', value: 'x' } };
    const { call } = await setup(d);
    const res = await call({ qty: 1 });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ runId: expect.any(String), error: 'The run failed before it could answer', code: 'step.settings' });
  });

  it('validates the step that answers', () => {
    expect(validate(answering({ respondStep: '' })).issues.find((i) => i.field === 'respondStep')?.code).toBe('field.required');
    expect(validate(answering({ respondStep: 'ghost' })).issues.find((i) => i.field === 'respondStep')?.code).toBe('respond.step');
    expect(validate(answering({})).ok).toBe(true);
  });
});

/* --------------------------------- RUN-35 --------------------------------- */

/** start → set a variable from the input; flow control in settings. */
const controlled = (flow: Record<string, unknown>, extra: Array<Partial<WorkflowNode> & { id: string; type: string }> = []) =>
  wf([manual, { id: 'keep', type: 'util.set', settings: { name: 'n', value: '{{start.n}}' } }, ...extra], undefined, { id: 'wf_flow', settings: { flow } as never });

describe('throttles, debounce, batching and priority (RUN-35)', () => {
  it('throttles runs per window, holding the rest for the next one', async () => {
    const h = createTestRuntime({ clock: new FakeClock('2026-03-02T10:00:00Z') });
    const d = controlled({ throttle: { limit: 2, seconds: 60 } });
    expect(migrate(d).definition.requires).toEqual(['flowControl']);
    const runs: Array<{ id: string }> = [];
    for (let i = 0; i < 5; i++) runs.push(await h.runtime.start(d, { n: i }, { tenantId: T }));
    await h.runtime.drain();
    const statuses = async () => Promise.all(runs.map(async (r) => (await h.runtime.get(T, r.id))!.status));
    expect((await statuses()).filter((s) => s === 'succeeded')).toHaveLength(2);
    const held = runs[4].id;
    expect(types(await h.runtime.events(T, held))).toContain('flow.throttled');
    h.clock.advance(60_000);
    await h.runtime.drain();
    expect((await statuses()).filter((s) => s === 'succeeded')).toHaveLength(4);
    await h.settle();
    expect(await statuses()).toEqual(Array(5).fill('succeeded'));
    // A throttle by key counts each key on its own.
    const byKey = controlled({ throttle: { limit: 1, seconds: 60, key: '{{start.n}}' } });
    const a = await h.runtime.start(byKey, { n: 'a' }, { tenantId: T });
    const b = await h.runtime.start(byKey, { n: 'b' }, { tenantId: T });
    await h.runtime.drain();
    expect((await h.runtime.get(T, a.id))!.status).toBe('succeeded');
    expect((await h.runtime.get(T, b.id))!.status).toBe('succeeded');
  });

  it('debounces: of runs with one key close together, only the last runs', async () => {
    const h = createTestRuntime();
    const d = controlled({ debounce: { seconds: 30, key: '{{start.n}}' } });
    const first = await h.runtime.start(d, { n: 'x' }, { tenantId: T });
    h.clock.advance(10_000);
    const second = await h.runtime.start(d, { n: 'x' }, { tenantId: T });
    const other = await h.runtime.start(d, { n: 'y' }, { tenantId: T });
    // A repeated delivery of the second doesn't count as a later run.
    await h.runtime.start(d, { n: 'x' }, { tenantId: T, idempotencyKey: 'd1' });
    await h.runtime.start(d, { n: 'x' }, { tenantId: T, idempotencyKey: 'd1' });
    await h.settle();
    const status = async (id: string) => (await h.runtime.get(T, id))!.status;
    expect(await status(first.id)).toBe('filtered');
    expect(await status(second.id)).toBe('filtered');
    expect(await status(other.id)).toBe('succeeded');
    expect(types(await h.runtime.events(T, first.id))).toContain('flow.debounced');
    const last = (await h.runtime.list(T, { workflowId: 'wf_flow', status: 'succeeded' })).items.map((r) => r.input);
    expect(last).toEqual(expect.arrayContaining([{ n: 'x' }, { n: 'y' }]));
  });

  it('batches triggers in a window into one run with their items, opening another when full', async () => {
    const h = createTestRuntime({ clock: new FakeClock('2026-03-02T10:00:00Z') });
    const d = controlled({ batch: { size: 3, seconds: 60 } });
    d.nodes[1].settings.value = '{{start.items | count}}';
    const runs: Array<{ id: string }> = [];
    for (let i = 0; i < 4; i++) runs.push(await h.runtime.start(d, { n: i }, { tenantId: T, idempotencyKey: `m${i}` }));
    // The same delivery again joins nothing.
    await h.runtime.start(d, { n: 0 }, { tenantId: T, idempotencyKey: 'm0' });
    expect(new Set(runs.map((r) => r.id)).size).toBe(2);
    await h.runtime.drain();
    expect((await h.runtime.get(T, runs[0].id))!.status).toBe('queued');
    await h.settle();
    const one = (await h.runtime.get(T, runs[0].id))!;
    expect(one.input).toEqual({ items: [{ n: 0 }, { n: 1 }, { n: 2 }] });
    expect(one.steps.keep.output).toEqual({ name: 'n', value: 3 });
    expect((await h.runtime.get(T, runs[3].id))!.input).toEqual({ items: [{ n: 3 }] });
    const ev = (await h.runtime.events(T, one.id)).find((e) => e.type === 'flow.batched');
    expect(ev?.data).toEqual({ count: 3 });
  });

  it('holds steps over a connection’s or provider’s limit, letting other branches go on', async () => {
    const h = createTestRuntime({ clock: new FakeClock('2026-03-02T10:00:00Z') });
    const d = controlled({ steps: [{ provider: 'util', limit: 1, seconds: 60 }] }, [{ id: 'again', type: 'util.set', settings: { name: 'm', value: '2' } }]);
    const run = await h.runtime.start(d, { n: 1 }, { tenantId: T });
    await h.runtime.drain();
    let r = (await h.runtime.get(T, run.id))!;
    expect(r.steps.keep.status).toBe('succeeded');
    expect(r.steps.again).toBeUndefined();
    const held = (await h.runtime.events(T, run.id)).find((e) => e.type === 'flow.throttled');
    expect(held).toMatchObject({ nodeId: 'again', data: { scope: 'provider:util', until: '2026-03-02T10:01:00.000Z' } });
    await h.settle();
    r = (await h.runtime.get(T, run.id))!;
    expect(r.status).toBe('succeeded');
    // Test runs aren't held.
    expect((await h.runtime.test(d, { n: 1 }, { tenantId: T })).status).toBe('succeeded');
  });

  it('puts a high-priority workflow’s jobs ahead in its tenant’s line, a bounded way', async () => {
    const h = createTestRuntime();
    const order: string[] = [];
    h.runtime.on('run.started', (e) => order.push(e.workflowId));
    for (let i = 0; i < 3; i++) await h.runtime.start(wf([manual], undefined, { id: 'wf_normal' }), {}, { tenantId: T });
    await h.runtime.start(controlled({ priority: 'high' }), { n: 1 }, { tenantId: T });
    await h.runtime.drain({ maxJobs: 1 });
    await new Promise((r) => setTimeout(r, 0));
    expect(order[0]).toBe('wf_flow');
  });

  it('refuses flow control a storage adapter can’t count for, and validates it', async () => {
    const h = createTestRuntime();
    Object.defineProperty(h.storage, 'bump', { value: undefined });
    await expect(h.runtime.start(controlled({ throttle: { limit: 1, seconds: 60 } }), {}, { tenantId: T })).rejects.toThrow(/counts/);
    const bad = (flow: unknown) => validate({ ...counter({}), settings: { flow } }).issues.filter((i) => i.code === 'flow.invalid').map((i) => i.path);
    expect(bad({ priority: 'high', throttle: { limit: 5, seconds: 60, key: '{{start.n}}' }, steps: [{ connection: 'c1', limit: 10, seconds: 1 }] })).toEqual([]);
    expect(bad({ priority: 'urgent' })).toEqual(['/settings/flow/priority']);
    expect(bad({ throttle: { limit: 0, seconds: 60 } })).toEqual(['/settings/flow/throttle']);
    expect(bad({ debounce: { seconds: 5, key: '{{start.n' } })).toEqual(['/settings/flow/debounce/key']);
    expect(bad({ batch: { size: 5, seconds: 60 }, debounce: { seconds: 5 } })).toEqual(['/settings/flow']);
    expect(bad({ steps: [{ connection: 'a', provider: 'b', limit: 1, seconds: 1 }] })).toEqual(['/settings/flow/steps/0']);
  });
});

/* ----------------------------- TST-12, TST-13 ----------------------------- */

describe('breakpoints and saved test cases (TST-12, TST-13)', () => {
  const chain = () =>
    wf([
      manual,
      { id: 'a', type: 'util.set', settings: { name: 'a', value: '{{start.n}}' } },
      { id: 'b', type: 'util.set', settings: { name: 'b', value: '{{vars.a * 2}}' } },
      { id: 'c', type: 'util.transform', settings: { mapping: 'total: {{vars.b + 1}}' } },
    ]);

  it('pauses a test run before a breakpoint, holding its state, then continues or stops on request', async () => {
    const h = createTestRuntime();
    const paused = await h.runtime.test(chain(), { n: 2 }, { tenantId: T, breakpoints: ['b', 'c'] });
    expect(paused.status).toBe('paused');
    expect(paused.steps.a.output).toEqual({ name: 'a', value: 2 });
    expect(paused.steps.b).toBeUndefined();
    const seen: string[] = [];
    const next = await h.runtime.continueTest(T, paused.id, { onEvent: (e) => seen.push(e.type) });
    expect(next.status).toBe('paused');
    expect(next.steps.b.output).toEqual({ name: 'b', value: 4 });
    expect(seen).toContain('step.succeeded');
    const done = await h.runtime.continueTest(T, paused.id);
    expect(done.status).toBe('succeeded');
    expect(done.steps.c.output).toEqual({ total: 5 });
    const ev = types(await h.runtime.events(T, paused.id));
    expect(ev.filter((e) => e === 'run.paused:b' || e === 'run.paused:c')).toHaveLength(2);
    // Stop cancels it where it is.
    const again = await h.runtime.test(chain(), { n: 2 }, { tenantId: T, breakpoints: ['c'] });
    expect((await h.runtime.continueTest(T, again.id, { stop: true })).status).toBe('cancelled');
    // Production runs ignore breakpoints: they're test-only.
    await expect(h.runtime.continueTest(T, (await h.runtime.start(chain(), { n: 1 }, { tenantId: T })).id)).rejects.toThrow(/test run/);
  });

  it('pauses before a step on every pass of a loop', async () => {
    const h = createTestRuntime();
    const r1 = await h.runtime.test(counter({}), {}, { tenantId: T, breakpoints: ['bump'] });
    expect(r1.status).toBe('paused');
    const r2 = await h.runtime.continueTest(T, r1.id);
    expect(r2.status).toBe('paused');
    expect(r2.steps.bump.output).toEqual({ name: 'n', value: 1 });
  });

  it('runs saved test cases and says which fail and why', async () => {
    const h = createTestRuntime();
    const d = chain();
    d.tests = [
      { id: 't1', name: 'Doubles', input: { n: 3 }, expect: { status: 'succeeded', ran: ['a', 'b', 'c'], outputs: { c: { total: 7 } } } },
      { id: 't2', name: 'Wrong sum', input: { n: 3 }, expect: { outputs: { c: { total: 8 } }, skipped: ['b'] } },
    ];
    expect(validate(d).issues.filter((i) => i.code === 'tests.invalid')).toEqual([]);
    expect(migrate(d).definition.requires).toBeUndefined();
    const results = await h.runtime.runTestCases(d, { tenantId: T });
    expect(results[0]).toMatchObject({ id: 't1', pass: true, failures: [] });
    expect(results[1].pass).toBe(false);
    expect(results[1].failures).toEqual(['“b” ran; expected it not to', '“c” output {"total":7}; expected {"total":8}']);
    expect(validate({ ...d, tests: [{ id: 'x', name: 'x', input: {}, expect: { ran: ['ghost'] } }] }).issues.find((i) => i.code === 'tests.invalid')?.message).toMatch(/ghost/);
  });
});

/* ----------------------------- VER-11, VER-12 ----------------------------- */


describe('diffs and publish warnings (VER-11, VER-12)', () => {
  it('shows every change between two versions, settings inside steps included', () => {
    const a = approval({});
    const b = structuredClone(a);
    b.name = 'Spend, v2';
    b.nodes[1].settings.message = 'Spend over €1k?';
    b.nodes[2].x = 400;
    b.nodes = b.nodes.filter((n) => n.id !== 'late');
    b.nodes.push({ id: 'note', type: 'util.set', settings: { name: 'n', value: '1' } });
    b.edges = b.edges.filter((e) => e.to !== 'late');
    b.edges.push({ id: 'e9', from: 'ok', to: 'note', port: 'expired' });
    const d = diffDefinitions(a, b);
    expect(d).toMatchObject({ added: ['note'], removed: ['late'], moved: ['yes'], same: false });
    expect(d.changed).toEqual([{ id: 'ok', changes: [{ path: 'settings.message', before: 'Spend?', after: 'Spend over €1k?' }] }]);
    expect(d.edges.added.map((e) => e.to)).toEqual(['note']);
    expect(d.edges.removed.map((e) => e.to)).toEqual(['late']);
    expect(d.workflow).toEqual([{ path: 'name', before: 'Test', after: 'Spend, v2' }]);
    expect(diffDefinitions(a, structuredClone(a)).same).toBe(true);
  });

  it('warns about steps waiting runs sit at that a new version removes or changes, with how many', async () => {
    const h = createTestRuntime();
    const v1 = approval({});
    for (let i = 0; i < 3; i++) await h.runtime.start(v1, {}, { tenantId: T });
    await h.runtime.drain();
    expect(await h.runtime.inFlight(T, 'wf_test', v1)).toEqual([]);
    const changed = structuredClone(v1);
    changed.nodes[1].settings.approver = 'bob';
    expect(await h.runtime.inFlight(T, 'wf_test', changed)).toEqual([{ nodeId: 'ok', change: 'changed', runs: 3, versions: [1] }]);
    const gone = { ...v1, nodes: v1.nodes.filter((n) => n.id !== 'ok'), edges: [] };
    expect((await h.runtime.inFlight(T, 'wf_test', gone))[0]).toMatchObject({ nodeId: 'ok', change: 'removed', runs: 3 });
    // Moving a step on the canvas changes nothing that matters.
    const moved = structuredClone(v1);
    moved.nodes[1].x = 999;
    expect(await h.runtime.inFlight(T, 'wf_test', moved)).toEqual([]);
  });
});

/* ----------------------------- VER-13, VER-14 ----------------------------- */

describe('migrating waiting runs and re-running on the current version (VER-13, VER-14)', () => {
  it('moves waiting runs to a new version by a step-ID mapping, audited, leaving the ones that can’t map', async () => {
    const audits: string[] = [];
    const h = createTestRuntime({ audit: (e) => void audits.push(e.action) });
    const v1 = { ...approval({}), version: 1 };
    const a = await h.runtime.start(v1, {}, { tenantId: T });
    const b = await h.runtime.start(v1, {}, { tenantId: T });
    await h.runtime.drain();
    // v2 renames the approval and the step after it, and changes the message.
    const v2 = structuredClone(v1);
    v2.version = 2;
    v2.nodes[1] = { ...v2.nodes[1], id: 'ask', settings: { ...v2.nodes[1].settings, message: 'Spend? (v2)' } };
    v2.nodes[2] = { ...v2.nodes[2], id: 'yes2' };
    v2.edges = v2.edges.map((e) => ({ ...e, from: e.from === 'ok' ? 'ask' : e.from, to: e.to === 'ok' ? 'ask' : e.to === 'yes' ? 'yes2' : e.to }));
    // Without a mapping, the approval isn't there: nothing moves.
    const none = await h.runtime.migrateRuns(T, { workflowId: 'wf_test', to: v2 });
    expect(none.migrated).toEqual([]);
    expect(none.skipped[0].reason).toMatch(/“ok” isn’t in the new version/);
    const r = await h.runtime.migrateRuns(T, { workflowId: 'wf_test', to: v2, mapping: { ok: 'ask', yes: 'yes2' }, runIds: [a.id], by: 'ada' });
    expect(r).toEqual({ migrated: [a.id], skipped: [] });
    const moved = (await h.runtime.get(T, a.id))!;
    expect(moved.version).toBe(2);
    expect(moved.waiting?.nodeId).toBe('ask');
    expect(moved.migratedFrom).toEqual([expect.objectContaining({ version: 1, by: 'ada' })]);
    expect(audits).toContain('run.migrated');
    expect(types(await h.runtime.events(T, a.id))).toContain('run.migrated');
    // The moved run continues on v2; the other stays on v1.
    await h.runtime.decide(T, a.id, 'approved', 'ann');
    await h.runtime.decide(T, b.id, 'approved', 'ann');
    await h.settle();
    expect((await h.runtime.get(T, a.id))!.steps.yes2.status).toBe('succeeded');
    expect((await h.runtime.get(T, b.id))!).toMatchObject({ version: 1, status: 'succeeded' });
    // A different kind of step at the same ID can't take a waiting run.
    const c = await h.runtime.start(v1, {}, { tenantId: T });
    await h.runtime.drain();
    const v3 = { ...structuredClone(v1), version: 3 };
    v3.nodes[1] = { id: 'ok', type: 'logic.delay', settings: { amount: 1, unit: 'hours' } };
    v3.edges = v3.edges.filter((e) => e.from !== 'ok').concat([{ id: 'x', from: 'ok', to: 'yes' }]);
    v3.nodes = v3.nodes.filter((n) => !['no', 'late'].includes(n.id));
    expect((await h.runtime.migrateRuns(T, { workflowId: 'wf_test', to: v3, runIds: [c.id] })).skipped[0].reason).toMatch(/different kind/);
  });

  it('refuses a migration that maps two steps to one, or that the tenant’s allowed steps don’t permit (G-31)', async () => {
    const h = createTestRuntime({ allowedSteps: () => ['trigger.manual', 'approval.request', 'util.set', 'logic.delay'] });
    const v1 = { ...approval({}), version: 1 };
    const a = await h.runtime.start(v1, {}, { tenantId: T });
    await h.runtime.drain();
    const v2 = { ...structuredClone(v1), version: 2 };
    await expect(h.runtime.migrateRuns(T, { workflowId: 'wf_test', to: v2, mapping: { yes: 'ok2', no: 'ok2' } })).rejects.toThrow(/both map to “ok2”/);
    // Mapped onto a step the run already has, which isn't moving.
    const onto = await h.runtime.migrateRuns(T, { workflowId: 'wf_test', to: v2, mapping: { start: 'ok' }, runIds: [a.id] });
    expect(onto.skipped[0].reason).toMatch(/would move onto “ok”/);
    // A version using a step this tenant may not use doesn't take its runs.
    const v3 = { ...structuredClone(v1), version: 3 };
    v3.nodes.push({ id: 'mail', type: 'email.send', settings: { to: 'a@example.com', subject: 's', body: 'b' } });
    v3.edges.push({ id: 'em', from: 'yes', to: 'mail' });
    await expect(h.runtime.migrateRuns(T, { workflowId: 'wf_test', to: v3 })).rejects.toMatchObject({ name: 'InvalidDefinitionError' });
    expect((await h.runtime.get(T, a.id))!.version).toBe(1);
  });

  it('runs a failed run again on the active version, recording both versions', async () => {
    const audits: string[] = [];
    const h = createTestRuntime({ audit: (e) => void audits.push(e.action) });
    const bad = wf([manual, { id: 'boom', type: 'util.set', settings: { name: '1bad', value: 'x' } }], undefined, { version: 1 });
    const failed = await h.runtime.start(bad, { n: 5 }, { tenantId: T });
    await h.settle();
    await expect(h.runtime.rerun(T, failed.id)).rejects.toThrow(/no active version/);
    const fixed = wf([manual, { id: 'boom', type: 'util.set', settings: { name: 'ok', value: '{{start.n}}' } }], undefined, { version: 2 });
    await h.runtime.activate(fixed, { tenantId: T });
    const again = await h.runtime.rerun(T, failed.id, { by: 'ada' });
    await h.settle();
    const done = (await h.runtime.get(T, again.id))!;
    expect(done).toMatchObject({ status: 'succeeded', version: 2, input: { n: 5 }, rerunOf: { runId: failed.id, version: 1 } });
    expect(audits).toContain('run.rerun');
    await expect(h.runtime.rerun(T, again.id)).rejects.toThrow(/Only a failed run/);
  });
});

/* --------------------------------- VER-15 --------------------------------- */


describe('environments and Git (VER-15)', () => {
  const crm = () => {
    const d = wf([manual, { id: 'post', type: 'http.request', settings: { method: 'GET', url: '{{env.API_URL}}/leads', connection: 'conn_dev' } }], undefined, { id: 'wf_crm', version: 4 });
    return d;
  };

  it('promotes a version to another environment by mapping its connections, without other edits', () => {
    const p = promote(crm(), { connections: { conn_dev: 'conn_prod' } });
    expect(p.missing).toEqual([]);
    expect(p.changes).toEqual(['post: connection conn_dev → conn_prod']);
    expect(p.definition.nodes[1].settings).toMatchObject({ connection: 'conn_prod', url: '{{env.API_URL}}/leads' });
    expect(p.definition.version).toBe(4);
    expect(promote(crm()).missing).toEqual(['conn_dev']);
    expect(diffDefinitions(crm(), p.definition).changed.map((c) => c.changes.map((x) => x.path))).toEqual([['settings.connection']]);
  });

  it('keeps definitions in Git as stable JSON, commits only what changed, and reads them back checked', async () => {
    const git = memoryGit();
    const a = crm();
    const first = await pushToGit(git, [a], { message: 'Add CRM sync' });
    expect(first).toEqual({ commit: 'c0001', changed: ['workflows/wf_crm.json'] });
    // Key order doesn't matter: the same definition makes the same file.
    const shuffled = Object.fromEntries(Object.entries(a).reverse()) as typeof a;
    expect(await pushToGit(git, [shuffled], { message: 'Again' })).toEqual({ commit: null, changed: [] });
    expect(git.files.get('workflows/wf_crm.json')).toBe(stableJson(a));
    git.files.set('workflows/broken.json', '{ nope');
    git.files.set('workflows/invalid.json', JSON.stringify({ id: 'wf_bad', schemaVersion: 1, name: 'x', nodes: [], edges: [] }));
    const pulled = await pullFromGit(git);
    expect(pulled.definitions.map((d) => d.id)).toEqual(['wf_crm']);
    expect(pulled.problems.map((p) => p.path).sort()).toEqual(['workflows/broken.json', 'workflows/invalid.json']);
    const pruned = await pushToGit(git, [a], { message: 'Tidy', prune: true });
    expect(pruned.changed.sort()).toEqual(['workflows/broken.json', 'workflows/invalid.json']);
    expect(git.log.map((c) => c.message)).toEqual(['Add CRM sync', 'Tidy']);
  });
});

/* --------------------------------- TEN-16 --------------------------------- */

describe('dedicated workers (TEN-16)', () => {
  it('serves a pinned tenant only from its own pool, never from the shared one', async () => {
    const h = createTestRuntime({ pools: { acme: ['t_acme'] } });
    const d = wf([manual, { id: 'a', type: 'util.set', settings: { name: 'x', value: '1' } }]);
    const pinned = await h.runtime.start(d, {}, { tenantId: 't_acme' });
    const other = await h.runtime.start(d, {}, { tenantId: 't_small' });
    // The shared pool runs everyone else's work, and leaves the pinned tenant's queued.
    await h.runtime.drain();
    expect((await h.runtime.get('t_small', other.id))!.status).toBe('succeeded');
    expect((await h.runtime.get('t_acme', pinned.id))!.status).toBe('queued');
    await h.runtime.drain({ pool: 'acme' });
    expect((await h.runtime.get('t_acme', pinned.id))!.status).toBe('succeeded');
    await expect(h.runtime.drain({ pool: 'nope' })).rejects.toThrow(/no worker pool/);
    const w = h.runtime.work({ pool: 'acme', pollMs: 5 });
    await w.stop();
  });

  it('refuses pools on a queue that can’t filter tenants', async () => {
    const h = createTestRuntime({ pools: { acme: ['t_acme'] } });
    Object.defineProperty(h.queue, 'tenantFilter', { value: false });
    await expect(h.runtime.drain()).rejects.toThrow(/tenantFilter/);
    expect(() => h.runtime.work()).toThrow(/tenantFilter/);
  });
});
