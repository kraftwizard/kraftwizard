/**
 * What a multi-tenant host builds on: metering, erasure, approval events and
 * deciding by run.
 */
import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import type { AuditEvent, RunEvent } from './types';
import type { WorkflowDefinition } from '../format/types';

const T = 't1';
const flaky = (): WorkflowDefinition => ({
  id: 'wf_meter',
  schemaVersion: 1,
  name: 'Meter',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {} },
    { id: 'each', type: 'logic.loop', settings: { items: '{{[1, 2, 3]}}' } },
    { id: 'x', type: 'app.flaky', settings: {} },
  ],
  edges: [
    { id: 'e1', from: 'start', to: 'each' },
    { id: 'e2', from: 'each', to: 'x', port: 'each' },
  ],
});
const approval = (approver = 'boss@acme.com'): WorkflowDefinition => ({
  id: 'wf_ok',
  schemaVersion: 1,
  name: 'OK',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {} },
    { id: 'ok', type: 'approval.request', settings: { approver, message: 'OK?' } },
  ],
  edges: [{ id: 'e1', from: 'start', to: 'ok' }],
});

describe('usage: a run is metered once', () => {
  it('counts each production run once — never per step, retry or loop pass — and leaves out test runs, replays and re-runs', async () => {
    let calls = 0;
    const h = createTestRuntime({ handlers: { 'app.flaky': () => (calls++ % 2 === 0 ? Promise.reject(Object.assign(new Error('busy'), { retryable: true })) : { output: {} }) } });
    h.runtime.registry.register({ type: 'app.flaky', version: 1, label: 'Flaky', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
    const first = await h.runtime.start(flaky(), {}, { tenantId: T });
    await h.runtime.start(flaky(), {}, { tenantId: T });
    await h.settle();
    expect(calls).toBeGreaterThan(6);
    await h.runtime.replay(T, first.id);
    await h.runtime.rerun(T, first.id, { definition: flaky() }).catch(() => undefined);
    await h.runtime.test(flaky(), {}, { tenantId: T });
    await h.settle();
    const u = await h.runtime.usage(T);
    // Regression: replays counted as runs.
    expect(u.production).toBe(2);
    expect(u.test).toBe(1);
    expect(u.replays).toBeGreaterThanOrEqual(1);
    expect((await h.runtime.usage('t2')).production).toBe(0);
  });
});

describe('erasing a data subject', () => {
  it('deletes every run of a subject, in any status, with its events and stored outputs, and nothing else', async () => {
    const audits: AuditEvent[] = [];
    const h = createTestRuntime({ audit: (e) => void audits.push(e), limits: { inlineOutputBytes: 16 } });
    const d: WorkflowDefinition = {
      id: 'wf_s',
      schemaVersion: 1,
      name: 'S',
      nodes: [
        { id: 'start', type: 'trigger.manual', settings: {} },
        { id: 'v', type: 'util.set', settings: { name: 'note', value: '{{start.note}}' } },
      ],
      edges: [{ id: 'e1', from: 'start', to: 'v' }],
    };
    const ann = await h.runtime.start(d, { note: 'ann’s long note, stored apart' }, { tenantId: T, subjects: ['person:ann', 'submission:1'] });
    const annWaiting = await h.runtime.start(approval(), {}, { tenantId: T, subjects: ['person:ann'] });
    const bob = await h.runtime.start(d, { note: 'bob’s long note, stored apart' }, { tenantId: T, subjects: ['person:bob'] });
    const other = await h.runtime.start(d, { note: 'x' }, { tenantId: 't2', subjects: ['person:ann'] });
    await h.settle();
    const ref = (await h.storage.getRun(T, ann.id))!.run.steps.v.outputRef!;
    expect(ref).toBeTruthy();
    expect((await h.runtime.list(T, { subject: 'person:ann' })).items.map((r) => r.id).sort()).toEqual([ann.id, annWaiting.id].sort());
    expect(await h.runtime.eraseSubject(T, 'person:ann', 'privacy@acme.com')).toBe(2);
    expect(await h.runtime.get(T, ann.id)).toBeNull();
    expect(await h.runtime.get(T, annWaiting.id)).toBeNull();
    expect(await h.runtime.events(T, ann.id)).toEqual([]);
    expect(await h.storage.getBlob(T, ref)).toBeNull();
    // Another subject, and another tenant's run with the same key, stay.
    expect((await h.runtime.get(T, bob.id))!.status).toBe('succeeded');
    expect((await h.runtime.get('t2', other.id))!.status).toBe('succeeded');
    expect(audits.find((a) => a.action === 'runs.deleted')).toMatchObject({ tenantId: T, actor: { id: 'privacy@acme.com' }, data: { subject: 'person:ann', count: 2 } });
    // Specific runs, by ID.
    expect(await h.runtime.deleteRuns(T, { ids: [bob.id] })).toBe(1);
    expect(await h.runtime.get(T, bob.id)).toBeNull();
  });

  it('passes the subjects on to replays and to the runs a run starts', async () => {
    const h = createTestRuntime();
    const d = approval();
    const r = await h.runtime.start({ ...d, nodes: d.nodes.slice(0, 1), edges: [] }, {}, { tenantId: T, subjects: ['person:ann'] });
    await h.settle();
    const again = await h.runtime.replay(T, r.id);
    expect(again.subjects).toEqual(['person:ann']);
    await expect(h.runtime.start(d, {}, { tenantId: T, subjects: Array.from({ length: 21 }, (_, i) => `k${i}`) })).rejects.toThrow(/up to 20/);
  });
});

describe('approvals', () => {
  it('says which wait each approval event belongs to', async () => {
    const h = createTestRuntime();
    const seen: RunEvent[] = [];
    h.runtime.on('*', (e) => void (e.type.startsWith('approval.') && seen.push(e)));
    const r = await h.runtime.start(approval(), {}, { tenantId: T });
    await h.runtime.drain();
    const waitId = (await h.runtime.get(T, r.id))!.waiting!.id;
    await h.runtime.decide(T, r.id, 'approved', 'boss@acme.com');
    await h.settle();
    expect(seen.map((e) => [e.type, e.data?.waitId])).toEqual([
      ['approval.requested', waitId],
      ['approval.decided', waitId],
    ]);
  });

  it('decides by run only for one of the step’s approvers, unless the host overrides, audited', async () => {
    const audits: AuditEvent[] = [];
    const h = createTestRuntime({ audit: (e) => void audits.push(e) });
    const r = await h.runtime.start(approval(), {}, { tenantId: T });
    await h.runtime.drain();
    // Regression: anyone the host named could decide, where a link's token is bound to its approver.
    await expect(h.runtime.decide(T, r.id, 'approved', 'mallory@acme.com')).rejects.toThrow(/isn’t one of this request’s approvers/);
    await expect(h.runtime.decide(T, r.id, 'approved')).rejects.toThrow(/isn’t one of/);
    expect((await h.runtime.get(T, r.id))!.status).toBe('waiting');
    await h.runtime.decide(T, r.id, 'approved', { by: { type: 'user', id: 'admin@acme.com' }, override: true });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.status).toBe('succeeded');
    expect(audits.find((a) => a.action === 'approval.decided')).toMatchObject({ actor: { id: 'admin@acme.com' }, data: { decision: 'approved', override: true } });
  });
});
