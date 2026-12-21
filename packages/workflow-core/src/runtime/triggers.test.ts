/**
 * Triggers' acceptance criteria: the manual start's input form (CAT-04),
 * registered app events (CAT-05), custom triggers started by `emit()`
 * (EMB-19), and typed outputs for downstream autocomplete (CAT-13).
 */
import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '../testing';
import { validate } from '../format/validate';
import { migrate } from '../format/migrate';
import { createStepRegistry } from '../steps/registry';
import { outputOf } from '../steps/outputs';
import { InputError } from './errors';
import type { WorkflowDefinition, WorkflowNode } from '../format/types';
import type { StepManifest } from '../steps/types';

const T = 'tenant_a';
function wf(nodes: Array<Partial<WorkflowNode> & { id: string; type: string }>, extra: Partial<WorkflowDefinition> = {}): WorkflowDefinition {
  const ns = nodes.map((n) => ({ settings: {}, ...n })) as WorkflowNode[];
  return { id: 'wf_test', schemaVersion: 1, version: 1, name: 'Test', nodes: ns, edges: ns.slice(1).map((n, i) => ({ id: `e${i + 1}`, from: ns[i].id, to: n.id })), ...extra };
}
const set = (id: string, value: string) => ({ id, type: 'util.set', settings: { name: id, value } });

describe('the manual start’s input form (CAT-04)', () => {
  const form = {
    fields: [
      { name: 'email', type: 'email', props: { label: 'Customer email', required: true } },
      { name: 'seats', type: 'number', props: { label: 'Seats', min: 1 } },
      { name: 'plan', type: 'select', props: { label: 'Plan', options: ['free', 'pro'] } },
    ],
  };
  const d = wf([{ id: 'start', type: 'trigger.manual', settings: { form } }, set('who', '{{start.email}} on {{start.plan}} x{{start.seats}}')], { requires: ['startForms'] });

  it('declares an input form, checked like any definition', () => {
    expect(validate(d).issues).toEqual([]);
    expect(migrate({ ...d, requires: undefined }).definition.requires).toEqual(['startForms']);
    const broken = { ...d, nodes: d.nodes.map((n) => (n.id === 'start' ? { ...n, settings: { form: { fields: [{ name: 'plan', type: 'select' }] } } } : n)) };
    expect(validate(broken).issues.map((i) => [i.code, i.nodeId, i.field])).toContainEqual(['trigger.form', 'start', 'form']);
  });

  it('starts a run only with input that fits the form, numbers as numbers', async () => {
    const h = createTestRuntime();
    const r = await h.runtime.start(d, { email: 'ada@example.com', seats: '12', plan: 'pro', _start: { by: 'u_1' } }, { tenantId: T });
    await h.settle();
    const run = (await h.runtime.get(T, r.id))!;
    expect(run.input).toEqual({ email: 'ada@example.com', seats: 12, plan: 'pro', _start: { by: 'u_1' } });
    expect(run.steps.who.output).toMatchObject({ value: 'ada@example.com on pro x12' });
    const err = await h.runtime.start(d, { seats: 0, plan: 'gold' }, { tenantId: T }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(InputError);
    expect((err as InputError).issues.map((i) => i.field)).toEqual(['email', 'seats', 'plan']);
    expect((await h.runtime.list(T)).items).toHaveLength(1);
  });

  it('types the trigger’s output from the form, for autocomplete (CAT-13)', () => {
    const registry = createStepRegistry();
    expect(outputOf(registry, 'trigger.manual', { form, inputs: 'note' })).toMatchObject({
      type: 'object',
      properties: { email: { type: 'string' }, seats: { type: 'number' }, plan: { type: 'string', enum: ['free', 'pro'] }, note: {} },
      required: ['email'],
    });
  });
});

describe('typed output (CAT-13)', () => {
  it('gives Transform data’s output a property per key, typed where the value says', () => {
    const registry = createStepRegistry();
    const out = outputOf(registry, 'util.transform', { mapping: 'name: {{form.name}}\ngreeting: Hello {{form.name}}\ncount: 3\nvip: true\nscore: {{form.score}}' });
    expect(out).toMatchObject({
      type: 'object',
      properties: { name: {}, greeting: { type: 'string' }, count: { type: 'number' }, vip: { type: 'boolean' }, score: {} },
      required: ['name', 'greeting', 'count', 'vip', 'score'],
    });
    // A step without settings-dependent output gives its manifest's.
    expect(outputOf(registry, 'logic.if', {})).toBe(registry.get('logic.if')!.output);
    expect(outputOf(registry, 'nope.unknown', {})).toBeUndefined();
  });
});

describe('registered app events (CAT-05, EMB-19)', () => {
  const dealChanged = {
    type: 'deal.stageChanged',
    label: 'Deal stage changed',
    payload: { type: 'object', properties: { dealId: { type: 'string' }, stage: { type: 'string' }, amount: { type: 'number' } }, required: ['dealId', 'stage'] },
  };
  // A trigger of the host's own that starts on that event (EMB-19).
  const won: StepManifest = {
    type: 'orbit.dealWon',
    version: 1,
    label: 'Deal won',
    group: 'Triggers',
    icon: 'trophy',
    trigger: true,
    event: 'deal.stageChanged',
    description: 'Starts a run when a deal is won in Orbit.',
    ports: [{ id: 'out', label: '' }],
    settings: [],
    output: dealChanged.payload,
  };
  const registry = () => createStepRegistry([won]).registerEvent(dealChanged);

  it('registers event types with a payload schema, which type the App event trigger’s output', () => {
    const r = registry();
    expect(r.events()).toEqual([dealChanged]);
    expect(outputOf(r, 'trigger.event', { event: 'deal.stageChanged' })).toMatchObject({ properties: { payload: dealChanged.payload } });
    expect(outputOf(r, 'orbit.dealWon', {})).toBe(won.output);
    expect(() => r.registerEvent({ type: 'Not An Event', label: 'x', payload: {} })).toThrow(/event type/);
  });

  it('emit(type, payload, { tenantId }) starts every active workflow listening, App event steps and custom triggers alike', async () => {
    const h = createTestRuntime({ registry: registry() });
    await h.runtime.activate(wf([{ id: 'changed', type: 'trigger.event', settings: { event: 'deal.stageChanged' } }, set('stage', '{{changed.payload.stage}}')], { id: 'wf_changed' }), { tenantId: T });
    await h.runtime.activate(wf([{ id: 'won', type: 'orbit.dealWon' }, set('deal', '{{won.dealId}} for {{won.amount}}')], { id: 'wf_won' }), { tenantId: T });
    // Another tenant's listeners never hear it.
    await h.runtime.activate(wf([{ id: 'won', type: 'orbit.dealWon' }, set('deal', '{{won.dealId}}')], { id: 'wf_won' }), { tenantId: 'tenant_b' });
    const { started } = await h.runtime.emit('deal.stageChanged', { dealId: 'D-1', stage: 'won', amount: 24000 }, { tenantId: T, idempotencyKey: 'D-1:won' });
    expect(started.map((r) => r.workflowId).sort()).toEqual(['wf_changed', 'wf_won']);
    await h.settle();
    const runs = Object.fromEntries((await Promise.all(started.map((r) => h.runtime.get(T, r.id)))).map((r) => [r!.workflowId, r!]));
    expect(runs.wf_changed.steps.stage.output).toMatchObject({ value: 'won' });
    // A custom trigger's output is the payload itself, as its manifest's schema says.
    expect(runs.wf_won.input).toEqual({ dealId: 'D-1', stage: 'won', amount: 24000 });
    expect(runs.wf_won.steps.deal.output).toMatchObject({ value: 'D-1 for 24000' });
    expect((await h.runtime.list('tenant_b')).items).toEqual([]);
    // The same key starts nothing new; a deactivated workflow stops listening.
    expect((await h.runtime.emit('deal.stageChanged', { dealId: 'D-1', stage: 'won' }, { tenantId: T, idempotencyKey: 'D-1:won' })).started.map((r) => r.id).sort()).toEqual(started.map((r) => r.id).sort());
    await h.runtime.deactivate(T, 'wf_won');
    expect((await h.runtime.emit('deal.stageChanged', { dealId: 'D-2', stage: 'lost' }, { tenantId: T })).started.map((r) => r.workflowId)).toEqual(['wf_changed']);
  });

  it('refuses a payload that doesn’t fit the registered schema, before anything starts', async () => {
    const h = createTestRuntime({ registry: registry() });
    await h.runtime.activate(wf([{ id: 'won', type: 'orbit.dealWon' }, set('deal', '{{won.dealId}}')], { id: 'wf_won' }), { tenantId: T });
    const err = await h.runtime.emit('deal.stageChanged', { dealId: 7 }, { tenantId: T }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(InputError);
    expect((err as InputError).message).toMatch(/dealId|stage/);
    expect((await h.runtime.list(T)).items).toEqual([]);
    // An event nobody registered is passed through unchecked, as before.
    expect((await h.runtime.emit('invoice.paid', { id: 1 }, { tenantId: T })).started).toEqual([]);
  });
});
