/**
 * Acceptance criteria of feature-list rows that were built without a test of
 * the criterion itself (G-39): branching and End (FLW-01, -02, -04, -05),
 * waits for events (FLW-09), runs pinned to their version (VER-07),
 * validation before running (RUN-07), retries and usage (RUN-10), missed
 * schedules (RUN-20), approval events (RUN-27), the error path (RUN-29) and
 * event subscribers (OBS-02).
 */
import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import { validate } from '../format/validate';
import { FatalError, InvalidDefinitionError, RetryableError } from './errors';
import type { RunEvent } from './types';
import type { WorkflowDefinition, WorkflowEdge, WorkflowNode } from '../format/types';

const T = 'tenant_a';
function wf(nodes: Array<Partial<WorkflowNode> & { id: string; type: string }>, edges?: Array<Omit<WorkflowEdge, 'id'>>, extra: Partial<WorkflowDefinition> = {}): WorkflowDefinition {
  const ns = nodes.map((n) => ({ settings: {}, ...n })) as WorkflowNode[];
  const es = (edges ?? ns.slice(1).map((n, i) => ({ from: ns[i].id, to: n.id }))).map((e, i) => ({ id: `e${i + 1}`, ...e }));
  return { id: 'wf_test', schemaVersion: 1, version: 1, name: 'Test', nodes: ns, edges: es, ...extra };
}
const manual = { id: 'start', type: 'trigger.manual', settings: { inputs: 'v' } };
const set = (id: string, value = id) => ({ id, type: 'util.set', settings: { name: 'path', value } });
const codes = (d: WorkflowDefinition) => validate(d).issues.map((i) => `${i.level}:${i.code}`);
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('branching and End (FLW-01, FLW-02, FLW-04, FLW-05)', () => {
  it('warns about an If with neither branch connected, and records the branch it took (FLW-01)', async () => {
    const lonely = wf([manual, { id: 'if', type: 'logic.if', settings: { logic: 'any', conditions: [{ left: '{{start.v}}', op: 'eq', right: 'a' }, { left: '{{start.v}}', op: 'eq', right: 'b' }] } }]);
    expect(codes(lonely)).toContain('warning:branch.none');
    const h = createTestRuntime();
    const r = await h.runtime.start(lonely, { v: 'b' }, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.steps.if).toMatchObject({ port: 'true', output: { result: true } });
  });

  it('routes a Switch to the first matching case, to Other otherwise, with any number of cases (FLW-02)', async () => {
    const cases = ['a', 'b', 'a', 'c', 'd', 'e', 'f', 'g'];
    const d = wf(
      [manual, { id: 'sw', type: 'logic.switch', settings: { value: '{{start.v}}', cases: cases.join('\n') } }, ...cases.map((_, i) => set(`c${i}`)), set('other')],
      [...cases.map((_, i) => ({ from: 'sw', to: `c${i}`, port: `case${i}` })), { from: 'start', to: 'sw' }, { from: 'sw', to: 'other', port: 'default' }]
    );
    expect(codes(d).filter((c) => c.startsWith('error'))).toEqual([]);
    const h = createTestRuntime();
    const port = async (v: string) => {
      const r = await h.runtime.start(d, { v }, { tenantId: T });
      await h.settle();
      return (await h.runtime.get(T, r.id))!.steps.sw;
    };
    expect(await port('a')).toMatchObject({ port: 'case0', output: { matched: 'a' } });
    expect(await port('g')).toMatchObject({ port: 'case7', output: { matched: 'g' } });
    expect(await port('zz')).toMatchObject({ port: 'default', output: { matched: null } });
  });

  it('routes a Switch by conditions too: the first case whose conditions match, Other otherwise (FLW-02)', async () => {
    const rules = [
      { label: 'Enterprise', logic: 'all', conditions: [{ left: '{{start.seats}}', op: 'gte', right: '500' }] },
      { label: 'Priority', logic: 'any', conditions: [{ left: '{{start.plan}}', op: 'eq', right: 'pro' }, { left: '{{start.seats}}', op: 'gte', right: '100' }] },
      // Matches what Enterprise matches too: the first match wins.
      { label: 'Big', conditions: [{ left: '{{start.seats}}', op: 'gte', right: '200' }] },
    ];
    const d = wf(
      [{ id: 'start', type: 'trigger.manual', settings: { inputs: 'seats\nplan' } }, { id: 'sw', type: 'logic.switch', settings: { mode: 'conditions', rules } }, set('ent'), set('prio'), set('big'), set('other')],
      [{ from: 'start', to: 'sw' }, { from: 'sw', to: 'ent', port: 'case0' }, { from: 'sw', to: 'prio', port: 'case1' }, { from: 'sw', to: 'big', port: 'case2' }, { from: 'sw', to: 'other', port: 'default' }],
      { requires: ['switchConditions'] }
    );
    expect(validate(d).issues).toEqual([]);
    const h = createTestRuntime();
    const port = async (input: Record<string, unknown>) => {
      const r = await h.runtime.start(d, input, { tenantId: T });
      await h.settle();
      return (await h.runtime.get(T, r.id))!.steps.sw;
    };
    expect(await port({ seats: 900, plan: 'free' })).toMatchObject({ port: 'case0', output: { matched: 'Enterprise' } });
    expect(await port({ seats: 5, plan: 'pro' })).toMatchObject({ port: 'case1', output: { matched: 'Priority' } });
    expect(await port({ seats: 5, plan: 'free' })).toMatchObject({ port: 'default', output: { matched: null } });
    // Its cases are checked like any conditions: references, operators, a label each.
    const broken = { ...d, nodes: d.nodes.map((n) => (n.id === 'sw' ? { ...n, settings: { mode: 'conditions', rules: [{ label: '', conditions: [{ left: '{{nowhere.x}}', op: 'near', right: '1' }] }] } } : n)) };
    expect(codes(broken)).toEqual(expect.arrayContaining(['error:ref.unknown', 'error:field.option', 'error:field.required']));
    expect(codes({ ...d, nodes: d.nodes.map((n) => (n.id === 'sw' ? { ...n, settings: { mode: 'conditions' } } : n)) })).toContain('error:field.required');
    // A secret can't decide the way a case goes (G-16).
    const secret = { ...d, nodes: d.nodes.map((n) => (n.id === 'sw' ? { ...n, settings: { mode: 'conditions', rules: [{ label: 'x', conditions: [{ left: '{{secrets.KEY}}', op: 'eq', right: 'a' }] }] } } : n)) };
    expect(codes(secret)).toContain('error:secret.use');
  });

  it('passes the one branch that arrives at a Merge straight on (FLW-04)', async () => {
    const d = wf(
      [manual, { id: 'if', type: 'logic.if', settings: { conditions: [{ left: '{{start.v}}', op: 'eq', right: 'yes' }] } }, set('yes'), set('no'), { id: 'merged', type: 'logic.merge', settings: {} }, set('after', '{{vars.path}}')],
      [{ from: 'start', to: 'if' }, { from: 'if', to: 'yes', port: 'true' }, { from: 'if', to: 'no', port: 'false' }, { from: 'yes', to: 'merged' }, { from: 'no', to: 'merged' }, { from: 'merged', to: 'after' }]
    );
    const h = createTestRuntime();
    for (const [v, path] of [['yes', 'yes'], ['nope', 'no']]) {
      const r = await h.runtime.start(d, { v }, { tenantId: T });
      await h.settle();
      const run = (await h.runtime.get(T, r.id))!;
      expect(run.status).toBe('succeeded');
      expect(run.steps.merged).toMatchObject({ status: 'succeeded', output: { from: path } });
      expect(run.steps.after.output).toMatchObject({ value: path });
    }
  });

  it('ends the run with the End step’s status and message, and nothing may follow it (FLW-05)', async () => {
    const d = wf([manual, { id: 'end', type: 'flow.end', settings: { status: 'failed', message: 'No budget for {{start.v}}' } }]);
    const h = createTestRuntime();
    const r = await h.runtime.start(d, { v: 'Q3' }, { tenantId: T });
    await h.settle();
    const run = (await h.runtime.get(T, r.id))!;
    expect(run.status).toBe('failed');
    expect(run.error).toMatchObject({ nodeId: 'end', message: 'No budget for Q3' });
    // A step after End is refused.
    const after = wf([manual, { id: 'end', type: 'flow.end', settings: { status: 'succeeded' } }, set('x')]);
    expect(validate(after).issues.filter((i) => i.level === 'error').map((i) => i.code)).toContain('edge.port');
  });

  it('refuses an error connection out of End: End can’t fail, so nothing can follow it (FLW-05)', () => {
    const d = wf([manual, { id: 'end', type: 'flow.end', settings: { status: 'failed' } }, set('alert')], [{ from: 'start', to: 'end' }, { from: 'end', to: 'alert', port: 'error' }]);
    const errors = validate(d).issues.filter((i) => i.level === 'error');
    expect(errors).toEqual([expect.objectContaining({ code: 'edge.fromEnd', nodeId: 'end', edgeId: 'e2', path: '/edges/1/port' })]);
  });
});

describe('waiting for an event (FLW-09)', () => {
  it('counts only events that arrive after the wait starts', async () => {
    const d = wf(
      [manual, { id: 'paid', type: 'logic.waitForEvent', settings: { event: 'invoice.paid', matchKey: 'id', matchValue: '{{start.v}}', timeout: 1, unit: 'days' } }, set('got'), set('late')],
      [{ from: 'start', to: 'paid' }, { from: 'paid', to: 'got', port: 'received' }, { from: 'paid', to: 'late', port: 'timeout' }]
    );
    const h = createTestRuntime();
    const early = await h.runtime.start(d, { v: 'INV-1' }, { tenantId: T });
    // Emitted while the run is still queued, before it waits: it doesn't count.
    expect((await h.runtime.emit('invoice.paid', { id: 'INV-1' }, { tenantId: T })).resumed).toEqual([]);
    await h.runtime.drain();
    expect((await h.runtime.get(T, early.id))!.status).toBe('waiting');
    await h.settle();
    expect((await h.runtime.get(T, early.id))!.steps.paid.port).toBe('timeout');
  });
});

describe('runs pinned to their version (VER-07)', () => {
  it('resumes a run waiting on an approval on its own version after a newer one is activated', async () => {
    const v = (version: number, label: string) =>
      wf(
        [manual, { id: 'ok', type: 'approval.request', settings: { approver: 'boss@x.io', timeout: 48 } }, set('done', label)],
        [{ from: 'start', to: 'ok' }, { from: 'ok', to: 'done', port: 'approved' }],
        { version }
      );
    const h = createTestRuntime();
    await h.runtime.activate(v(7, 'v7'), { tenantId: T });
    const r = await h.runtime.start(v(7, 'v7'), {}, { tenantId: T });
    await h.runtime.drain();
    await h.runtime.activate(v(8, 'v8'), { tenantId: T });
    await h.runtime.resumeWait(h.tokenFor('ok'), { decision: 'approved' });
    await h.settle();
    const run = (await h.runtime.get(T, r.id))!;
    expect(run.version).toBe(7);
    expect(run.steps.done.output).toMatchObject({ value: 'v7' });
  });
});

describe('validation before running (RUN-07)', () => {
  it('refuses an invalid definition with exactly the errors validate() reports, before anything runs', async () => {
    const d = wf([manual, set('a', '{{nowhere.x}}'), { id: 'b', type: 'util.set', settings: {} }]);
    const h = createTestRuntime();
    const err = await h.runtime.start(d, {}, { tenantId: T }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(InvalidDefinitionError);
    expect((err as InvalidDefinitionError).issues).toEqual(validate(d).issues.filter((i) => i.level === 'error'));
    expect((await h.runtime.list(T)).items).toEqual([]);
  });
});

describe('retries (RUN-10)', () => {
  it('reports each retry as an event and counts the run once', async () => {
    let calls = 0;
    const h = createTestRuntime({
      handlers: {
        'http.request': () => {
          if (++calls < 3) throw new RetryableError('busy', { retryAfterMs: 5000 });
          return { output: { status: 200 } };
        },
      },
    });
    const r = await h.runtime.start(wf([manual, { id: 'call', type: 'http.request', settings: { url: 'https://api.example.com' } }]), {}, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('succeeded');
    const failed = (await h.runtime.events(T, r.id)).filter((e) => e.type === 'step.failed');
    expect(failed.map((e) => e.data?.willRetry)).toEqual([true, true]);
    expect(await h.runtime.usage(T)).toMatchObject({ production: 1, test: 0 });
  });
});

describe('missed schedules (RUN-20)', () => {
  const daily = wf([{ id: 'tick', type: 'trigger.schedule', settings: { cron: '0 9 * * *', timezone: 'UTC' } }, set('x')], undefined, { id: 'wf_daily' });

  it('runs every missed tick with "all", none with "skip", and reports each missed tick', async () => {
    for (const [missed, runs] of [['all', 4], ['skip', 0], ['once', 1]] as const) {
      const h = createTestRuntime();
      h.clock.set('2026-01-05T08:00:00Z');
      await h.runtime.activate(daily, { tenantId: T, missed });
      const events: RunEvent[] = [];
      h.runtime.on('schedule.missed', (e) => events.push(e));
      // Ticks due on the 5th, 6th, 7th and 8th.
      h.clock.set('2026-01-08T10:00:00Z');
      await h.runtime.runSchedules();
      await tick();
      expect((await h.runtime.usage(T)).production).toBe(runs);
      expect(events.length).toBe(4 - runs);
    }
  });
});

describe('approval events (RUN-27)', () => {
  it('emits approval.requested, then approval.expired once at the deadline, with the approver', async () => {
    const d = wf(
      [manual, { id: 'ok', type: 'approval.request', settings: { approver: 'boss@x.io', message: 'Approve?', timeout: 24 } }, set('late')],
      [{ from: 'start', to: 'ok' }, { from: 'ok', to: 'late', port: 'expired' }]
    );
    const h = createTestRuntime();
    const seen: RunEvent[] = [];
    h.runtime.on('*', (e) => {
      if (e.type.startsWith('approval.')) seen.push(e);
    });
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    await h.settle();
    await tick();
    expect(seen.map((e) => e.type)).toEqual(['approval.requested', 'approval.expired']);
    expect(seen[0].data).toMatchObject({ approver: 'boss@x.io', message: 'Approve?' });
    expect(seen[1]).toMatchObject({ runId: r.id, nodeId: 'ok', data: { approver: 'boss@x.io' } });
  });
});

describe('Request approval (FLW-10, as re-scoped for G-17)', () => {
  it('branches Approved, Rejected and Expired; its event has no token, which goes to deliverApproval; the decision is its output', async () => {
    const d = wf(
      [manual, { id: 'ok', type: 'approval.request', settings: { approver: 'boss@x.io', message: 'Approve {{start.v}}?', timeout: 24 } }, set('yes'), set('no'), set('late')],
      [{ from: 'start', to: 'ok' }, { from: 'ok', to: 'yes', port: 'approved' }, { from: 'ok', to: 'no', port: 'rejected' }, { from: 'ok', to: 'late', port: 'expired' }]
    );
    const h = createTestRuntime();
    const seen: RunEvent[] = [];
    h.runtime.on('approval.requested', (e) => seen.push(e));
    const ran = async (decide?: 'approved' | 'rejected') => {
      const r = await h.runtime.start(d, { v: '€90' }, { tenantId: T });
      await h.runtime.drain();
      if (decide) await h.runtime.resumeWait(h.tokenFor('ok'), { decision: decide, comment: 'ok by me' });
      await h.settle();
      return (await h.runtime.get(T, r.id))!;
    };
    const approved = await ran('approved');
    expect(approved.steps.ok).toMatchObject({ port: 'approved', output: { decision: 'approved', by: 'boss@x.io', comment: 'ok by me', decidedAt: expect.any(String) } });
    expect((await ran('rejected')).steps.ok.port).toBe('rejected');
    expect((await ran()).steps.ok).toMatchObject({ port: 'expired', output: { decision: 'expired', by: null } });
    await tick();
    expect(seen[0].data).toMatchObject({ approver: 'boss@x.io', message: 'Approve €90?', deadline: expect.any(String) });
    const token = h.approvals[0].to[0].token;
    expect(token).toMatch(/^kwt_/);
    expect(JSON.stringify(seen)).not.toContain(token);
  });
});

describe('the workflow error path (RUN-29)', () => {
  it('starts once for a run that timed out, and a failure inside the error path never starts it again', async () => {
    const h = createTestRuntime({
      limits: { totalSeconds: 60 },
      handlers: {
        'http.request': () => {
          throw new FatalError('alert service down');
        },
      },
    });
    // The error path itself fails, and names itself as its error path.
    const alert = wf([{ id: 'failure', type: 'trigger.manual', settings: {} }, { id: 'page', type: 'http.request', settings: { url: 'https://alerts.example.com' } }], undefined, {
      id: 'wf_alert',
      settings: { errorPath: { workflowId: 'wf_alert' } },
    });
    await h.runtime.activate(alert, { tenantId: T });
    // Over its total duration (RUN-18) while it waits.
    const d = wf([manual, { id: 'wait', type: 'logic.delay', settings: { amount: 5, unit: 'minutes' } }, set('x')], undefined, { settings: { errorPath: { workflowId: 'wf_alert' } } });
    const r = await h.runtime.start(d, {}, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('timed_out');
    const paths = (await h.runtime.list(T, { workflowId: 'wf_alert' })).items;
    expect(paths).toHaveLength(1);
    expect(paths[0]).toMatchObject({ errorPathOf: r.id, status: 'failed' });
  });
});

describe('event subscribers (OBS-02)', () => {
  it('can’t block or break a run, whether they throw or reject', async () => {
    const h = createTestRuntime();
    h.runtime.on('*', () => {
      throw new Error('subscriber bug');
    });
    h.runtime.on('*', (async () => {
      throw new Error('async subscriber bug');
    }) as never);
    h.runtime.on('*', () => new Promise(() => undefined) as never);
    const unhandled: unknown[] = [];
    const onUnhandled = (e: unknown) => unhandled.push(e);
    process.on('unhandledRejection', onUnhandled);
    try {
      const r = await h.runtime.start(wf([manual, set('a'), set('b')]), {}, { tenantId: T });
      await h.settle();
      await tick();
      expect((await h.runtime.get(T, r.id))!.status).toBe('succeeded');
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
});
