/** Form submitted (CAT-01): a submission from the form's preview starts nothing when the trigger ignores preview submissions. */
import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import type { WorkflowDefinition } from '../format/types';

const T = 'tenant_a';
const signup = (skipTests?: boolean): WorkflowDefinition => ({
  id: 'wf_signup',
  schemaVersion: 1,
  name: 'Sign-ups',
  nodes: [
    { id: 'form', type: 'trigger.form', settings: { form: 'signup', ...(skipTests === undefined ? {} : { skipTests }) } },
    { id: 'hello', type: 'util.set', settings: { name: 'hi', value: 'Hi {{form.name}}' } },
  ],
  edges: [{ id: 'e1', from: 'form', to: 'hello' }],
});

describe('preview submissions (CAT-01)', () => {
  it('runs no step for a preview submission when the trigger ignores them, as it does by default', async () => {
    for (const def of [signup(), signup(true)]) {
      const h = createTestRuntime();
      const events: string[] = [];
      h.runtime.on('*', (e) => events.push(e.type));
      const run = await h.runtime.start(def, { name: 'Ada' }, { tenantId: T, preview: true });
      await h.settle();
      const stored = (await h.runtime.get(T, run.id))!;
      expect(stored).toMatchObject({ status: 'filtered', mode: 'test' });
      expect(stored.endedAt).toBeDefined();
      expect(stored.steps).toEqual({});
      expect(events).toEqual(['run.queued', 'run.filtered']);
      // Never counted as a production run, and nothing left queued.
      expect(await h.runtime.usage(T)).toMatchObject({ production: 0, test: 1 });
      expect(h.queue.nextDueAt()).toBeNull();
    }
  });

  it('runs a preview submission like any other when the trigger doesn’t ignore them, and real submissions always', async () => {
    const h = createTestRuntime();
    const preview = await h.runtime.start(signup(false), { name: 'Ada' }, { tenantId: T, preview: true });
    const real = await h.runtime.start(signup(), { name: 'Bo' }, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, preview.id))!.steps.hello.output).toMatchObject({ value: 'Hi Ada' });
    expect((await h.runtime.get(T, real.id))!.steps.hello.output).toMatchObject({ value: 'Hi Bo' });
    expect(await h.runtime.usage(T)).toMatchObject({ production: 2, test: 0 });
  });

  it('only applies to form triggers, and keeps the submission’s idempotency key', async () => {
    const h = createTestRuntime();
    const manual: WorkflowDefinition = { ...signup(), nodes: [{ id: 'form', type: 'trigger.manual', settings: {} }, signup().nodes[1]] };
    const run = await h.runtime.start(manual, { name: 'Ada' }, { tenantId: T, preview: true });
    await h.settle();
    expect((await h.runtime.get(T, run.id))!.status).toBe('succeeded');

    const a = await h.runtime.start(signup(), { name: 'Ada' }, { tenantId: T, preview: true, idempotencyKey: 'sub_1' });
    const b = await h.runtime.start(signup(), { name: 'Ada' }, { tenantId: T, preview: true, idempotencyKey: 'sub_1' });
    expect(b.id).toBe(a.id);
  });
});
