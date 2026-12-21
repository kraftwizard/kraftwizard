/**
 * `beforeStart` is told what started each run, so a host can
 * stop new starts — schedule ticks at a plan's limit — without refusing what
 * runs already in flight start: replays, re-runs, error paths, sub-workflows.
 */
import { describe, expect, it } from 'vitest';
import { createTestRuntime, fakeCredentials } from '../testing';
import { QuotaError } from './errors';
import { createWebhookHandler } from './webhooks';
import { createEmailHandler } from './email';
import type { StartInfo } from './engine';
import type { WorkflowDefinition, WorkflowNode } from '../format/types';

const T = 't1';
const wf = (id: string, trigger: WorkflowNode, ...steps: WorkflowNode[]): WorkflowDefinition => ({
  id,
  schemaVersion: 1,
  name: id,
  nodes: [trigger, ...steps],
  edges: steps.map((s, i) => ({ id: `e${i}`, from: i === 0 ? trigger.id : steps[i - 1].id, to: s.id })),
});
const set = (id = 'v', value = '1'): WorkflowNode => ({ id, type: 'util.set', settings: { name: 'x', value } });
const manual: WorkflowNode = { id: 'start', type: 'trigger.manual', settings: {} };

function setup(gate?: (info: StartInfo) => void) {
  const seen: StartInfo[] = [];
  const credentials = fakeCredentials({ secrets: { [T]: { 'webhook:wf_hook': 'tok_123456' } } });
  const h = createTestRuntime({
    credentials,
    beforeStart: (info) => {
      seen.push(info);
      gate?.(info);
    },
  });
  const last = (workflowId: string) => seen.filter((s) => s.workflowId === workflowId).at(-1);
  return { ...h, seen, last, credentials };
}

describe('what started a run', () => {
  it('names each trigger: manual, form, webhook, schedule, app event and email', async () => {
    const h = setup();
    await h.runtime.start(wf('wf_manual', manual, set()), {}, { tenantId: T });
    expect(h.last('wf_manual')).toEqual({ tenantId: T, workflowId: 'wf_manual', mode: 'production', source: 'manual' });

    await h.runtime.start(wf('wf_form', { id: 'form', type: 'trigger.form', settings: { form: 'signup' } }, set()), { name: 'Ada' }, { tenantId: T });
    expect(h.last('wf_form')?.source).toBe('form');

    await h.runtime.activate(wf('wf_hook', { id: 'hook', type: 'trigger.webhook', settings: { path: '/in', auth: 'token', method: 'POST' } }, set()), { tenantId: T });
    const handle = createWebhookHandler({ runtime: h.runtime, storage: h.storage, credentials: h.credentials, clock: h.clock });
    expect((await handle({ tenantId: T, workflowId: 'wf_hook', method: 'POST', headers: { 'x-webhook-token': 'tok_123456' }, body: '{}' })).status).toBe(202);
    expect(h.last('wf_hook')?.source).toBe('webhook');

    h.clock.set('2026-01-05T08:00:00Z');
    await h.runtime.activate(wf('wf_tick', { id: 'tick', type: 'trigger.schedule', settings: { cron: '0 9 * * *', timezone: 'UTC' } }, set()), { tenantId: T });
    h.clock.set('2026-01-05T09:00:30Z');
    await h.runtime.runSchedules();
    expect(h.last('wf_tick')?.source).toBe('schedule');

    await h.runtime.activate(wf('wf_paid', { id: 'evt', type: 'trigger.event', settings: { event: 'invoice.paid' } }, set()), { tenantId: T });
    await h.runtime.emit('invoice.paid', { id: 'inv_1' }, { tenantId: T });
    expect(h.last('wf_paid')?.source).toBe('event');

    await h.runtime.activate(wf('wf_mail', { id: 'mail', type: 'trigger.email', settings: { address: 'support@in.example.com' } }, set()), { tenantId: T });
    const receive = createEmailHandler({ runtime: h.runtime, storage: h.storage, now: () => h.clock.now() });
    await receive({ tenantId: T, workflowId: 'wf_mail', from: 'ada@example.com', to: ['support@in.example.com'], subject: 'Hi', text: 'Hello', messageId: '<m1@example.com>' });
    expect(h.last('wf_mail')?.source).toBe('email');
  });

  it('names a replay, a re-run, an error path and a sub-workflow by the run they come from', async () => {
    const h = setup();
    const done = await h.runtime.start(wf('wf_a', manual, set()), {}, { tenantId: T });
    await h.settle();
    await h.runtime.replay(T, done.id);
    expect(h.last('wf_a')).toMatchObject({ source: 'replay', replayOf: done.id });

    const bad = await h.runtime.start(wf('wf_b', manual, { id: 'boom', type: 'util.set', settings: { name: '1bad', value: 'x' } }), {}, { tenantId: T });
    await h.settle();
    await h.runtime.activate({ ...wf('wf_b', manual, set()), version: 2 }, { tenantId: T });
    await h.runtime.rerun(T, bad.id);
    expect(h.last('wf_b')).toMatchObject({ source: 'rerun', rerunOf: { runId: bad.id } });

    await h.runtime.activate(wf('wf_alert', { id: 'failure', type: 'trigger.manual', settings: {} }, set()), { tenantId: T });
    const failing = { ...wf('wf_c', manual, { id: 'boom', type: 'util.set', settings: { name: '1bad', value: 'x' } }), settings: { errorPath: { workflowId: 'wf_alert' } } };
    const c = await h.runtime.start(failing, {}, { tenantId: T });
    await h.settle();
    expect(h.last('wf_alert')).toMatchObject({ source: 'errorPath', errorPathOf: c.id });

    await h.runtime.activate(wf('wf_child', manual, set()), { tenantId: T });
    const parent = await h.runtime.start(wf('wf_parent', manual, { id: 'call', type: 'flow.subworkflow', settings: { workflow: 'wf_child', version: 'active', wait: true, timeout: 24 } }), {}, { tenantId: T });
    await h.settle();
    expect(h.last('wf_child')).toMatchObject({ source: 'subworkflow', parent: { runId: parent.id, nodeId: 'call' } });
  });

  it('lets a host stop new schedule ticks and keep what runs in flight start', async () => {
    // A plan at its limit: no new scheduled starts, everything else goes on.
    const h = setup((info) => {
      if (info.source === 'schedule') throw new QuotaError('This month’s scheduled runs are used up');
    });
    h.clock.set('2026-01-05T08:00:00Z');
    await h.runtime.activate(wf('wf_tick', { id: 'tick', type: 'trigger.schedule', settings: { cron: '0 9 * * *', timezone: 'UTC' } }, set()), { tenantId: T });
    await h.runtime.activate(wf('wf_child', manual, set()), { tenantId: T });
    const inFlight = await h.runtime.start(wf('wf_parent', manual, { id: 'call', type: 'flow.subworkflow', settings: { workflow: 'wf_child', version: 'active', wait: true, timeout: 24 } }), {}, { tenantId: T });
    h.clock.set('2026-01-05T09:00:30Z');
    await h.runtime.runSchedules();
    // What's due now only: settle() would jump to the parent's timeout, a day on, and the next tick.
    await h.runtime.drain();
    expect((await h.runtime.list(T, { workflowId: 'wf_tick' })).items).toEqual([]);
    expect((await h.runtime.get(T, inFlight.id))!.status).toBe('succeeded');
    expect(h.seen.map((s) => s.source).sort()).toEqual(['manual', 'schedule', 'subworkflow']);
    // Regression: a refused tick was tried again at every runSchedules() once its claim lapsed, and started when the limit lifted. It passes, like a definition that can't run.
    h.clock.advance(60_000);
    await h.runtime.runSchedules();
    expect(h.seen.filter((s) => s.source === 'schedule')).toHaveLength(1);
  });

  it('carries the host’s reference: the start’s, or the one beforeStart returns instead, never inherited', async () => {
    const h = setup();
    const given = await h.runtime.start(wf('wf_a', manual, set()), {}, { tenantId: T, hostRef: 'res_1' });
    expect(given.hostRef).toBe('res_1');
    expect(h.last('wf_a')?.hostRef).toBe('res_1');
    await h.settle();
    // A replay is a new start: it doesn't inherit the reference.
    expect((await h.runtime.replay(T, given.id)).hostRef).toBeUndefined();
    const swap = createTestRuntime({ beforeStart: ({ hostRef }) => ({ hostRef: `${hostRef ?? 'none'}:reserved` }) });
    expect((await swap.runtime.start(wf('wf_a', manual, set()), {}, { tenantId: T, hostRef: 'res_2' })).hostRef).toBe('res_2:reserved');
    await expect(h.runtime.start(wf('wf_a', manual, set()), {}, { tenantId: T, hostRef: 'x'.repeat(201) })).rejects.toThrow(/1 to 200 characters/);
  });

  it('takes the source the host gives, when nothing more specific says', async () => {
    const h = setup();
    await h.runtime.start(wf('wf_manual', manual, set()), {}, { tenantId: T, source: 'form' });
    expect(h.last('wf_manual')?.source).toBe('form');
  });
});
