/**
 * Single-step test (TST-02): "Test this step" runs one step against the
 * upstream steps' pinned or sample data — no other step runs.
 */
import { describe, expect, it, vi } from 'vitest';
import { createStepRegistry, type StepManifest, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { dryRun, isolateStep } from './testRun';

const step = (type: string, output: StepManifest['output']): StepManifest => ({
  type,
  version: 1,
  label: type,
  group: 'Actions',
  icon: 'box',
  description: type,
  ports: [{ id: 'out', label: '' }],
  settings: [{ id: `wf-${type}`, name: 'message', type: 'text', props: { label: 'Message' } }],
  output,
});
const registry = createStepRegistry([
  step('acme.lookup', { type: 'object', properties: { score: { type: 'number' } } }),
  step('acme.notify', { type: 'object', properties: { sent: { type: 'string' } } }),
]);

const def = (): WorkflowDefinition => ({
  id: 'wf_one',
  schemaVersion: 1,
  name: 'One step',
  nodes: [
    { id: 'form', type: 'trigger.form', settings: { form: 'leads' } },
    { id: 'tier', type: 'util.set', settings: { name: 'tier', value: 'gold' } },
    { id: 'lookup', type: 'acme.lookup', settings: { message: '{{form.name}}' } },
    { id: 'check', type: 'logic.if', settings: { logic: 'all', conditions: [{ left: '{{lookup.score}}', op: 'gt', right: '5' }] } },
    { id: 'notify', type: 'acme.notify', settings: { message: '{{form.name}} scored {{lookup.score}}, {{vars.tier}}' } },
    { id: 'after', type: 'acme.notify', settings: { message: 'later' } },
  ],
  edges: [
    { id: 'e1', from: 'form', to: 'tier' },
    { id: 'e2', from: 'tier', to: 'lookup' },
    { id: 'e3', from: 'lookup', to: 'check' },
    // The step under test is on the No branch: the pinned If passes on to it anyway.
    { id: 'e4', from: 'check', to: 'notify', port: 'false' },
    { id: 'e5', from: 'notify', to: 'after' },
  ],
});

describe('single-step test (TST-02)', () => {
  it('runs only the step, on the pinned and sample outputs of the steps before it', async () => {
    const lookup = vi.fn(() => ({ output: { score: 99 } }));
    const notify = vi.fn((ctx: { settings: Record<string, unknown> }) => ({ output: { sent: String(ctx.settings.message) } }));
    const record = await dryRun({
      definition: def(),
      input: { name: 'Ada' },
      registry,
      handlers: { 'acme.lookup': lookup, 'acme.notify': notify },
      pins: { lookup: { score: 2 } },
      only: 'notify',
    });
    expect(record.status).toBe('succeeded');
    // No step before it ran: they are pinned, with no attempts; the trigger only hands over the test input.
    expect(lookup).not.toHaveBeenCalled();
    for (const id of ['lookup', 'check']) expect(record.steps[id]).toMatchObject({ status: 'succeeded', pinned: true, attempts: [] });
    expect(record.input).toEqual({ name: 'Ada' });
    // The step ran once, with its input from the upstream data, and nothing after it ran.
    expect(notify).toHaveBeenCalledTimes(1);
    expect(record.steps.notify.attempts).toHaveLength(1);
    expect(record.steps.notify.output).toEqual({ sent: 'Ada scored 2, gold' });
    expect(record.steps.after).toBeUndefined();
  });

  it('pins every step before it to the output the inspector shows, keeping the tester’s own pins', () => {
    const alone = isolateStep({ definition: def(), registry, id: 'notify', pins: { lookup: { score: 2 } }, input: { name: 'Ada' } })!;
    expect(alone.definition.nodes.map((n) => n.id)).toEqual(['form', 'tier', 'lookup', 'check', 'notify']);
    expect(alone.definition.edges.map((e) => [e.from, e.to, e.port])).toEqual([
      ['form', 'tier', undefined],
      ['tier', 'lookup', undefined],
      ['lookup', 'check', undefined],
      ['check', 'notify', 'true'],
    ]);
    expect(alone.pins).toEqual({ lookup: { score: 2 }, check: { result: true } });
  });

  it('runs what comes before a step inside a For each, which only the loop can give its item', () => {
    const looped: WorkflowDefinition = {
      ...def(),
      nodes: [
        { id: 'form', type: 'trigger.form', settings: { form: 'leads' } },
        { id: 'each', type: 'logic.loop', settings: { items: '{{form.items}}' } },
        { id: 'notify', type: 'acme.notify', settings: { message: '{{item}}' } },
      ],
      edges: [
        { id: 'e1', from: 'form', to: 'each' },
        { id: 'e2', from: 'each', to: 'notify', port: 'each' },
      ],
    };
    expect(isolateStep({ definition: looped, registry, id: 'notify', pins: {}, input: {} })).toBeNull();
  });
});
