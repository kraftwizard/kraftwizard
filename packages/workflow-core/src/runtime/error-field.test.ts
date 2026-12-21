/**
 * A step's error names the setting at fault when there is one (TST-09), on
 * the attempt, the `step.failed` event and the run's error, so the editor's
 * "Fix it" can go straight to it.
 */
import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import { FatalError } from './errors';
import type { RunEvent } from './types';
import type { WorkflowDefinition, WorkflowNode } from '../format/types';

const T = 't1';
const wf = (step: WorkflowNode): WorkflowDefinition => ({
  id: 'wf_field',
  schemaVersion: 1,
  name: 'Field',
  nodes: [{ id: 'start', type: 'trigger.manual', settings: {} }, step],
  edges: [{ id: 'e1', from: 'start', to: step.id }],
});

type Options = NonNullable<Parameters<typeof createTestRuntime>[0]>;

async function failed(step: WorkflowNode, o: Options = {}, input: Record<string, unknown> = {}) {
  const h = createTestRuntime(o);
  h.runtime.registry.register({ type: 'app.check', version: 1, label: 'Check', group: 'Actions', icon: 'zap', description: 'x', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' } });
  const events: RunEvent[] = [];
  h.runtime.on('step.failed', (e) => void events.push(e));
  const r = await h.runtime.start(wf(step), input, { tenantId: T });
  await h.settle();
  const run = (await h.runtime.get(T, r.id))!;
  return { run, attempt: run.steps[step.id]?.attempts.at(-1), event: events.at(-1) };
}

describe('the setting at fault (TST-09)', () => {
  it('names the setting whose template couldn’t be worked out', async () => {
    // A budget of 0 ms stops the first template there is, every time.
    const { run, attempt, event } = await failed({ id: 'note', type: 'util.set', settings: { name: 'n', value: '{{start.note}}' } }, { limits: { renderMs: 0 } });
    // Regression: the error said which step, never which setting.
    expect(run.error).toMatchObject({ nodeId: 'note', code: 'step.template', field: 'value' });
    expect(attempt?.error).toMatchObject({ code: 'step.template', field: 'value' });
    expect(event?.data?.error).toMatchObject({ code: 'step.template', field: 'value' });
  });

  it('names the setting a built-in step refuses', async () => {
    const { run } = await failed({ id: 'pause', type: 'logic.delay', settings: { amount: '{{start.minutes}}', unit: 'minutes' } }, {}, { minutes: 0 });
    expect(run.error).toMatchObject({ nodeId: 'pause', code: 'step.settings', field: 'amount' });
  });

  it('keeps the field a custom step gives, and leaves it out when there is none', async () => {
    const named = await failed({ id: 'c', type: 'app.check', settings: {} }, { handlers: { 'app.check': () => Promise.reject(new FatalError('The account ID is wrong', { code: 'app.account', field: 'account' })) } });
    expect(named.run.error).toMatchObject({ code: 'app.account', field: 'account' });
    const plain = await failed({ id: 'c', type: 'app.check', settings: {} }, { handlers: { 'app.check': () => Promise.reject(new FatalError('No', { code: 'app.no' })) } });
    expect(plain.run.error).toEqual({ nodeId: 'c', code: 'app.no', message: 'No' });
    expect(plain.attempt?.error).not.toHaveProperty('field');
  });
});
