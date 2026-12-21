/** Wait until (FLW-08): waits for a date and time from an expression, in the workflow's time zone; a time already past continues at once. */
import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import type { WorkflowDefinition } from '../format/types';

const T = 'tenant_a';
const onboarding = (until: string, timezone?: string): WorkflowDefinition => ({
  id: 'wf_start',
  schemaVersion: 1,
  name: 'First day',
  ...(timezone ? { settings: { timezone } } : {}),
  nodes: [
    { id: 'form', type: 'trigger.form', settings: { form: 'hire' } },
    { id: 'wait', type: 'logic.waitUntil', settings: { until } },
    { id: 'hello', type: 'util.set', settings: { name: 'done', value: 'yes' } },
  ],
  edges: [
    { id: 'e1', from: 'form', to: 'wait' },
    { id: 'e2', from: 'wait', to: 'hello' },
  ],
});

describe('wait until (FLW-08)', () => {
  it('waits until a local time in the workflow’s time zone, taken from the trigger’s data', async () => {
    // 2026-01-05 09:00 UTC now; 09:00 in New York on the 6th is 14:00 UTC.
    const h = createTestRuntime();
    const run = await h.runtime.start(onboarding('{{form.startDate}} 09:00', 'America/New_York'), { startDate: '2026-01-06' }, { tenantId: T });
    await h.runtime.drain();
    const waiting = (await h.runtime.get(T, run.id))!;
    expect(waiting.status).toBe('waiting');
    expect(waiting.waiting).toMatchObject({ kind: 'delay', resumeAt: '2026-01-06T14:00:00.000Z' });
    await h.settle();
    const done = (await h.runtime.get(T, run.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.wait.output).toEqual({ until: '2026-01-06T14:00:00.000Z', resumedAt: '2026-01-06T14:00:00.000Z' });
  });

  it('reads the same local time differently in another zone, and an ISO time with an offset as given', async () => {
    const h = createTestRuntime();
    const tokyo = await h.runtime.start(onboarding('2026-01-06 09:00', 'Asia/Tokyo'), {}, { tenantId: T });
    const iso = await h.runtime.start(onboarding('2026-01-06T09:00:00+01:00', 'Asia/Tokyo'), {}, { tenantId: T });
    await h.runtime.drain();
    expect((await h.runtime.get(T, tokyo.id))!.waiting).toMatchObject({ resumeAt: '2026-01-06T00:00:00.000Z' });
    expect((await h.runtime.get(T, iso.id))!.waiting).toMatchObject({ resumeAt: '2026-01-06T08:00:00.000Z' });
  });

  it('continues at once when the time has already passed, without waiting', async () => {
    const h = createTestRuntime();
    const events: string[] = [];
    h.runtime.on('*', (e) => events.push(e.type));
    const run = await h.runtime.start(onboarding('2026-01-05 08:00', 'Europe/London'), {}, { tenantId: T });
    await h.runtime.drain();
    const done = (await h.runtime.get(T, run.id))!;
    expect(done.status).toBe('succeeded');
    expect(done.steps.wait.output).toEqual({ until: '2026-01-05T08:00:00.000Z', resumedAt: '2026-01-05T09:00:00.000Z' });
    expect(events).not.toContain('run.waiting');
  });
});
