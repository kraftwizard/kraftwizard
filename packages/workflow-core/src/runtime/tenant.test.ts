import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import type { AuditEvent } from './types';
import type { WorkflowDefinition } from '../format/types';

const approval: WorkflowDefinition = {
  id: 'wf_approve',
  schemaVersion: 1,
  version: 3,
  name: 'Approve',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {} },
    { id: 'ok', type: 'approval.request', settings: { approver: 'boss@acme.com', message: 'OK?' } },
    { id: 'big', type: 'util.transform', settings: { mapping: 'note: {{start.note}}' } },
  ],
  edges: [
    { id: 'e1', from: 'start', to: 'ok' },
    { id: 'e2', from: 'ok', to: 'big', port: 'approved' },
  ],
};

function setup() {
  const audit: AuditEvent[] = [];
  const h = createTestRuntime({ audit: (e) => void audit.push(e), limits: { inlineOutputBytes: 32 } });
  return { h, audit, token: () => h.tokenFor('ok') };
}

describe('audit events (TEN-13)', () => {
  it('name the actor, tenant, target and time of each run action and decision', async () => {
    const { h, audit, token } = setup();
    const ada = { type: 'user' as const, id: 'u_ada', name: 'Ada' };
    const r = await h.runtime.start(approval, { note: 'x'.repeat(60) }, { tenantId: 't1' });
    await h.runtime.drain();
    await h.runtime.pause('t1', r.id, ada);
    await h.runtime.resume('t1', r.id, 'u_bob');
    await h.runtime.resumeWait(token(), { decision: 'approved', by: 'boss@acme.com' });
    await h.runtime.drain();
    const done = await h.runtime.replay('t1', r.id, ada);
    await h.runtime.cancel('t1', done.id);

    expect(audit.map((e) => e.action)).toEqual(['run.paused', 'run.resumed', 'approval.decided', 'run.replayed', 'run.cancelled']);
    expect(audit[0]).toMatchObject({ schema: 'kw.audit/1', tenantId: 't1', actor: ada, target: { type: 'run', id: r.id, workflowId: 'wf_approve' } });
    expect(audit[1].actor).toEqual({ type: 'user', id: 'u_bob' });
    expect(audit[2]).toMatchObject({ actor: { type: 'user', id: 'boss@acme.com' }, data: { decision: 'approved' } });
    expect(audit[3].data).toEqual({ replayOf: r.id });
    expect(audit[4].actor).toEqual({ type: 'api', id: 'host' });
    for (const e of audit) expect(Number.isNaN(Date.parse(e.at))).toBe(false);
    // Run events record who as before.
    expect((await h.runtime.events('t1', r.id)).find((e) => e.type === 'run.paused')?.data).toEqual({ by: 'u_ada' });
  });

  it('cover activation, deletion and export, and a failing sink never undoes the action', async () => {
    const audit: AuditEvent[] = [];
    const h = createTestRuntime({
      audit: (e) => {
        audit.push(e);
        throw new Error('sink down');
      },
    });
    await h.runtime.activate({ ...approval, nodes: [{ id: 'start', type: 'trigger.event', settings: { event: 'deal.won' } }], edges: [] }, { tenantId: 't1', by: 'u_ada' });
    await h.runtime.deactivate('t1', 'wf_approve', 'u_ada');
    await h.runtime.deleteRuns('t1', {}, 'u_ada');
    await h.runtime.exportTenant('t1', 'u_ada');
    await h.runtime.deleteTenant('t1', 'u_ada');
    expect(audit.map((e) => [e.action, e.target.type])).toEqual([
      ['workflow.activated', 'workflow'],
      ['workflow.deactivated', 'workflow'],
      ['runs.deleted', 'tenant'],
      ['tenant.exported', 'tenant'],
      ['tenant.deleted', 'tenant'],
    ]);
    expect(await h.storage.getActivation('t1', 'wf_approve')).toBeNull();
  });
});

describe('tenant export and deletion (TEN-11)', () => {
  it('exports everything a tenant has as JSON, and deletion leaves nothing in storage or the queue', async () => {
    const { h, token } = setup();
    const waiting = await h.runtime.start(approval, { note: 'y'.repeat(60) }, { tenantId: 't1' });
    await h.runtime.drain();
    const t = token();
    const other = await h.runtime.start(approval, { note: 'z' }, { tenantId: 't2' });
    await h.runtime.drain();
    // A queued job for t1 that hasn't run yet.
    await h.runtime.start({ ...approval, id: 'wf_more' }, {}, { tenantId: 't1' });

    const out = await h.runtime.exportTenant('t1');
    expect(out).toMatchObject({ schema: 'kw.tenant-export/1', tenantId: 't1' });
    expect(out.runs.map((r) => r.run.id)).toContain(waiting.id);
    expect(JSON.parse(JSON.stringify(out)).runs[0].events.length).toBeGreaterThan(0);

    await h.runtime.deleteTenant('t1');
    const left = await h.runtime.exportTenant('t1');
    expect([left.runs, left.definitions, left.activations, left.schedules]).toEqual([[], [], [], []]);
    expect(await h.runtime.get('t1', waiting.id)).toBeNull();
    await expect(h.runtime.resumeWait(t, { decision: 'approved' })).rejects.toMatchObject({ code: 'token.invalid' });
    await h.runtime.drain();
    expect((await h.runtime.list('t1', {})).items).toEqual([]);
    expect(await h.runtime.get('t2', other.id)).not.toBeNull();
  });
});

describe('test runs stay within their run (TEN-01)', () => {
  it('hand onEvent only the test run’s own events, and never run other tenants’ queued work', async () => {
    // Regression, found writing the Next.js example: onEvent saw every event in the process,
    // and test() drained the shared queue, running other tenants' production jobs.
    const h = createTestRuntime();
    const simple: WorkflowDefinition = {
      id: 'wf_simple',
      schemaVersion: 1,
      name: 'Simple',
      nodes: [
        { id: 'start', type: 'trigger.manual', settings: {} },
        { id: 'v', type: 'util.set', settings: { name: 'a', value: '{{start.secret}}' } },
      ],
      edges: [{ id: 'e1', from: 'start', to: 'v' }],
    };
    const other = await h.runtime.start(simple, { secret: 'tenant-b-data' }, { tenantId: 't2' });
    const seen: string[] = [];
    const leaked: unknown[] = [];
    const r = await h.runtime.test(simple, { secret: 'mine' }, { tenantId: 't1', onEvent: (e) => (seen.push(e.runId), e.tenantId !== 't1' && leaked.push(e)) });
    expect(r.status).toBe('succeeded');
    expect(leaked).toEqual([]);
    expect(new Set(seen)).toEqual(new Set([r.id]));
    expect((await h.runtime.get('t2', other.id))!.status).toBe('queued');
    await h.runtime.drain();
    expect((await h.runtime.get('t2', other.id))!.status).toBe('succeeded');
    expect((await h.runtime.get('t1', r.id))!.status).toBe('succeeded');
  });
});

describe('deciding an approval in the host’s own UI (RUN-25)', () => {
  it('decides by run ID once, records who decided, and the link token stops working', async () => {
    const { h, audit, token } = setup();
    const r = await h.runtime.start(approval, { note: 'n' }, { tenantId: 't1' });
    await h.runtime.drain();
    await h.runtime.decide('t1', r.id, 'approved', { by: { type: 'user', id: 'u_ada' }, comment: 'Looks right', override: true });
    await h.runtime.drain();
    const done = (await h.runtime.get('t1', r.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.ok.port).toBe('approved');
    expect((await h.runtime.events('t1', r.id)).find((e) => e.type === 'approval.decided')?.data).toEqual({ waitId: expect.any(String), decision: 'approved', by: 'u_ada', comment: 'Looks right' });
    expect(audit.at(-1)).toMatchObject({ action: 'approval.decided', actor: { id: 'u_ada' } });
    await expect(h.runtime.decide('t1', r.id, 'rejected')).rejects.toThrow(/isn’t waiting/);
    await expect(h.runtime.resumeWait(token(), { decision: 'rejected' })).rejects.toMatchObject({ code: 'token.invalid' });
    await expect(h.runtime.decide('t2', r.id, 'approved')).rejects.toThrow();
  });
});

describe('retry audit (RUN-14)', () => {
  it('names the step a retried run continues from', async () => {
    const audits: AuditEvent[] = [];
    const h = createTestRuntime({ audit: (e) => void audits.push(e), handlers: { 'app.boom': () => Promise.reject(Object.assign(new Error('boom'), { code: 'app.boom', retryable: false })) } });
    h.runtime.registry.register({ type: 'app.boom', version: 1, label: 'Boom', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
    const r = await h.runtime.start(
      { id: 'wf_r', schemaVersion: 1, name: 'R', nodes: [{ id: 'start', type: 'trigger.manual', settings: {} }, { id: 'boom', type: 'app.boom', settings: {} }], edges: [{ id: 'e1', from: 'start', to: 'boom' }] },
      {},
      { tenantId: 't1' }
    );
    await h.settle();
    await h.runtime.retry('t1', r.id, { type: 'user', id: 'ops' });
    // Regression: the retry cleared the run's error before the audit read it, so fromStep was null.
    expect(audits.find((a) => a.action === 'run.retried')!.data).toEqual({ fromStep: 'boom' });
  });
});

describe('tenancy (G-40)', () => {
  const failing: WorkflowDefinition = {
    id: 'wf_fail',
    schemaVersion: 1,
    name: 'Fail',
    nodes: [
      { id: 'start', type: 'trigger.manual', settings: {} },
      { id: 'boom', type: 'app.boom', settings: {} },
    ],
    edges: [{ id: 'e1', from: 'start', to: 'boom' }],
  };
  const waitFor: WorkflowDefinition = {
    id: 'wf_wait',
    schemaVersion: 1,
    name: 'Wait',
    nodes: [
      { id: 'start', type: 'trigger.manual', settings: {} },
      { id: 'paid', type: 'logic.waitForEvent', settings: { event: 'invoice.paid', matchKey: 'id', matchValue: '7', timeout: 1, unit: 'days' } },
    ],
    edges: [{ id: 'e1', from: 'start', to: 'paid' }],
  };

  it('keeps every run action, decision and app event to the run’s own tenant', async () => {
    const h = createTestRuntime({ handlers: { 'app.boom': () => Promise.reject(Object.assign(new Error('boom'), { code: 'app.boom', retryable: false })) } });
    h.runtime.registry.register({ type: 'app.boom', version: 1, label: 'Boom', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
    const asked = await h.runtime.start(approval, {}, { tenantId: 't1' });
    const failed = await h.runtime.start(failing, {}, { tenantId: 't1' });
    const waiting = await h.runtime.start(waitFor, {}, { tenantId: 't1' });
    await h.settle(60_000);
    for (const call of [
      () => h.runtime.decide('t2', asked.id, 'approved', 'mallory'),
      () => h.runtime.retry('t2', failed.id),
      () => h.runtime.skip('t2', failed.id, { output: {} }),
      () => h.runtime.pause('t2', asked.id),
      () => h.runtime.resume('t2', asked.id),
      () => h.runtime.cancel('t2', asked.id),
    ]) {
      await expect(call()).rejects.toMatchObject({ name: 'RunStateError' });
    }
    expect(await h.runtime.get('t2', asked.id)).toBeNull();
    expect(await h.runtime.events('t2', asked.id)).toEqual([]);
    // Another tenant's event with the same type and value resumes nothing here.
    expect((await h.runtime.emit('invoice.paid', { id: '7' }, { tenantId: 't2' })).resumed).toEqual([]);
    expect((await h.runtime.get('t1', waiting.id))!.status).toBe('waiting');
    expect((await h.runtime.get('t1', asked.id))!.status).toBe('waiting');
    expect((await h.runtime.get('t1', failed.id))!.status).toBe('failed');
    // A token works whoever calls it, and only on its own tenant's run.
    await h.runtime.resumeWait(h.tokenFor('ok'), { decision: 'approved' });
    await h.settle(60_000);
    expect((await h.runtime.get('t1', asked.id))!.status).toBe('succeeded');
  });

  it('audits each secret and connection a step reads, by name, never its value', async () => {
    const audits: AuditEvent[] = [];
    const credentials = {
      secret: async (_t: string, name: string) => (name === 'KEY' ? 'sk_live_very_secret_value' : undefined),
      connection: async () => ({ id: 'conn_crm', type: 'http', auth: { kind: 'bearer' as const, token: 'tok_conn_secret_value' } }),
    };
    const h = createTestRuntime({ audit: (e) => void audits.push(e), credentials, handlers: { 'app.use': async (ctx) => (await ctx.connection('conn_crm'), { output: { n: ctx.settings.n } }) } });
    h.runtime.registry.register({ type: 'app.use', version: 1, label: 'Use', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [{ name: 'n', type: 'text', props: {} } as never], output: { type: 'object' } });
    const r = await h.runtime.start(
      { id: 'wf_use', schemaVersion: 1, name: 'Use', nodes: [{ id: 'start', type: 'trigger.manual', settings: {} }, { id: 'use', type: 'app.use', settings: { n: 'Bearer {{secrets.KEY}}' } }], edges: [{ id: 'e1', from: 'start', to: 'use' }] },
      {},
      { tenantId: 't1' }
    );
    await h.settle();
    const used = audits.filter((a) => a.action === 'credential.used');
    expect(used.map((a) => a.data)).toEqual([
      { stepId: 'use', kind: 'secret', name: 'KEY' },
      { stepId: 'use', kind: 'connection', connectionId: 'conn_crm' },
    ]);
    expect(used[0]).toMatchObject({ tenantId: 't1', target: { type: 'run', id: r.id } });
    expect(JSON.stringify(audits)).not.toMatch(/very_secret|conn_secret/);
  });

  it('refreshes an expired token once however many processes need it at once (TEN-03)', async () => {
    const { MemoryQueue, MemoryStorage } = await import('./memory');
    const { createRuntime } = await import('./engine');
    let refreshes = 0;
    let expiresAt = '2000-01-01T00:00:00.000Z';
    const credentials = {
      secret: async () => undefined,
      connection: async () => ({ id: 'conn', type: 'http', auth: { kind: 'oauth2' as const, accessToken: `at_${refreshes}`, expiresAt } }),
      refresh: async () => {
        refreshes++;
        await new Promise((r) => setTimeout(r, 300));
        expiresAt = '2100-01-01T00:00:00.000Z';
        return { id: 'conn', type: 'http', auth: { kind: 'oauth2' as const, accessToken: `at_${refreshes}`, expiresAt } };
      },
    };
    // Two processes: their own runtimes, one database.
    const storage = new MemoryStorage();
    const seen: string[] = [];
    const handlers = { 'app.use': async (ctx: import('./types').StepContext) => ({ output: { token: ((await ctx.connection('conn')).auth as { accessToken: string }).accessToken.length } }) };
    const make = () => createRuntime({ storage, queue: new MemoryQueue(), credentials, handlers });
    const [a, b] = [make(), make()];
    const def = { id: 'wf_tok', schemaVersion: 1, name: 'Tok', nodes: [{ id: 'start', type: 'trigger.manual', settings: {} }, { id: 'use', type: 'app.use', settings: {} }], edges: [{ id: 'e1', from: 'start', to: 'use' }] };
    for (const rt of [a, b]) rt.registry.register({ type: 'app.use', version: 1, label: 'Use', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
    const runs = await Promise.all([a.start(def, {}, { tenantId: 't1' }), b.start(def, {}, { tenantId: 't1' })]);
    await Promise.all([a.drain(), b.drain()]);
    for (const [rt, run] of [[a, runs[0]], [b, runs[1]]] as const) seen.push((await rt.get('t1', run.id))!.status);
    expect(seen).toEqual(['succeeded', 'succeeded']);
    expect(refreshes).toBe(1);
  });
});
