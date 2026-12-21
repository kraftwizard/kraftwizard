import { describe, expect, it } from 'vitest';
import { createStepRegistry, validate, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { addAfter, addFree, connect, copySteps, deleteSteps, duplicateStep, insertOnEdge, paste, tidy, uniqueId } from './operations';
import { EditorStore } from './store';

const registry = createStepRegistry();
const base = (): WorkflowDefinition => ({
  id: 'wf_t',
  schemaVersion: 1,
  name: 'Test',
  nodes: [
    { id: 'form', type: 'trigger.form', name: 'Form submitted', settings: { formId: 'contact' }, x: 0, y: 0 },
    { id: 'check', type: 'logic.if', name: 'Is a company', settings: { conditions: [] }, x: 0, y: 130 },
    { id: 'slack', type: 'slack.message', name: 'Tell sales', settings: { text: 'New lead {{form.email}}' }, x: -190, y: 260 },
  ],
  edges: [
    { id: 'e1', from: 'form', to: 'check' },
    { id: 'e2', from: 'check', to: 'slack', port: 'true' },
  ],
});

describe('graph edits', () => {
  it('gives each new step a readable ID that is not reserved (GOV-03)', () => {
    const d = base();
    expect(uniqueId(d, 'slack.message')).toBe('slack2');
    expect(uniqueId(d, 'logic.if')).toBe('if');
    // `vars` is a namespace, so a Set variable step can't take it.
    expect(uniqueId({ ...d, nodes: [] }, 'util.set')).toBe('set');
  });

  it('refuses the same connection twice, cycles and edges into the trigger (CNV-06), and adds parallel branches (FLW-14)', () => {
    const d = base();
    expect(connect(d, registry, 'check', 'true', 'form')).toMatchObject({ ok: false, reason: 'toTrigger' });
    expect(connect(d, registry, 'check', 'true', 'slack')).toMatchObject({ ok: false, reason: 'used' });
    const twin = { ...d, nodes: [...d.nodes, { id: 'mail', type: 'email.send', settings: {}, x: 190, y: 260 }] };
    const par = connect(twin, registry, 'check', 'true', 'mail');
    expect(par.ok).toBe(true);
    if (par.ok) expect(par.definition.edges.filter((e) => e.from === 'check' && e.port === 'true').map((e) => e.to)).toEqual(['slack', 'mail']);
    const added = addAfter(d, registry, 'check', 'email.send', 'true', true);
    expect(added.ok && added.definition.edges.filter((e) => e.port === 'true').length).toBe(2);
    if (added.ok) expect(added.value.x).toBe(0);
    expect(connect(d, registry, 'slack', 'out', 'check')).toMatchObject({ ok: false, reason: 'cycle' });
    const ok = connect(d, registry, 'check', 'false', 'slack');
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.definition.edges.find((e) => e.port === 'false')?.to).toBe('slack');
    expect(d.edges).toHaveLength(2);
  });

  it('adds a step on the free output of a branch', () => {
    const r = addAfter(base(), registry, 'check', 'email.send');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const e = r.definition.edges.find((x) => x.to === r.value.id)!;
    expect(e).toMatchObject({ from: 'check', port: 'false' });
  });

  it('inserts into a connection when every output is used (CNV-05)', () => {
    const r = addAfter(base(), registry, 'form', 'util.set');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const id = r.value.id;
    expect(r.definition.edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual([`${id}>check`, 'check>slack', `form>${id}`].sort());
    expect(r.definition.nodes.find((n) => n.id === 'check')!.y).toBe(260);
    expect(validate(r.definition).issues.filter((i) => i.code !== 'field.required')).toEqual([]);
  });

  it('inserting on an edge keeps the branch port on the incoming side', () => {
    const r = insertOnEdge(base(), registry, 'e2', 'util.set');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.definition.edges.find((e) => e.to === r.value.id)).toMatchObject({ from: 'check', port: 'true' });
  });

  it('refuses a second trigger', () => {
    expect(addFree(base(), registry, 'trigger.manual')).toMatchObject({ ok: false, reason: 'oneTrigger' });
  });

  it('joins the ends of a chain when a step in the middle is deleted', () => {
    const d = deleteSteps(base(), ['check']);
    expect(d.edges).toEqual([expect.objectContaining({ from: 'form', to: 'slack' })]);
  });

  it('duplicates a step with a new ID and name', () => {
    const r = duplicateStep(base(), registry, 'slack');
    expect(r.ok && r.value).toMatchObject({ id: 'slack2', name: 'Tell sales copy' });
  });

  it('rewrites references between pasted steps and leaves out steps the tenant may not use (CNV-08)', () => {
    const d = base();
    const clip = copySteps(d, ['check', 'slack']);
    clip.nodes[1].settings = { text: '{{check.result}} and {{ form.email }}' };
    const r = paste(d, registry, clip, null);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [ifId, slackId] = r.value.ids;
    expect(ifId).toBe('if');
    expect(r.definition.nodes.find((n) => n.id === slackId)!.settings.text).toBe('{{if.result}} and {{ form.email }}');
    expect(r.definition.edges.some((e) => e.from === ifId && e.to === slackId && e.port === 'true')).toBe(true);

    const limited = paste(d, registry, clip, new Set(['logic.if']));
    expect(limited.ok && limited.value).toMatchObject({ ids: ['if'], refused: ['slack.message'] });
  });

  it('tidies branches side by side under their parent, in port order', () => {
    const r = addAfter(base(), registry, 'check', 'email.send');
    if (!r.ok) throw new Error('add failed');
    const t = tidy(r.definition, registry);
    const at = Object.fromEntries(t.nodes.map((n) => [n.id, n]));
    expect(at.form.y).toBe(0);
    expect(at.slack.y).toBe(at[r.value.id].y);
    expect(at.slack.x!).toBeLessThan(at[r.value.id].x!);
    expect(at.check.x).toBe(at.form.x);
  });
});

describe('EditorStore', () => {
  it('undoes and redoes edits, and tracks unsaved changes', () => {
    const s = new EditorStore(base(), { registry });
    expect(s.getState().dirty).toBe(false);
    s.apply(deleteSteps(s.getState().definition, ['slack']));
    expect(s.getState()).toMatchObject({ dirty: true, canUndo: true });
    s.undo();
    expect(s.getState()).toMatchObject({ dirty: false, canRedo: true });
    expect(s.getState().definition.nodes).toHaveLength(3);
    s.redo();
    expect(s.getState().definition.nodes).toHaveLength(2);
    s.markSaved(7);
    expect(s.getState()).toMatchObject({ dirty: false, revision: 7 });
  });

  it('marks the definition that was sent as saved, so edits made since stay unsaved, and counts loads (G-06)', () => {
    const s = new EditorStore(base(), { registry });
    s.apply(deleteSteps(s.getState().definition, ['slack']));
    const sent = s.getState().definition;
    s.apply({ ...sent, name: 'Renamed while saving' });
    s.markSaved(2, sent);
    expect(s.getState()).toMatchObject({ dirty: true, revision: 2 });
    s.undo();
    expect(s.getState().dirty).toBe(false);
    const loads = s.loads;
    s.load(base());
    expect(s.loads).toBe(loads + 1);
  });

  it('merges quick edits of the same field into one undo step', () => {
    const s = new EditorStore(base(), { registry });
    const rename = (name: string) => s.apply({ ...s.getState().definition, name }, { coalesce: 'name' });
    rename('A');
    rename('AB');
    rename('ABC');
    s.undo();
    expect(s.getState().definition.name).toBe('Test');
  });

  it('lays out steps that have no position, on load and on setDefinition, and keeps the ones that do, with no undo step and nothing unsaved', () => {
    const bare = (): WorkflowDefinition => ({ ...base(), nodes: base().nodes.map(({ x: _x, y: _y, ...n }) => (void _x, void _y, n)) });
    const s = new EditorStore(bare(), { registry });
    const at = (id: string) => s.getState().definition.nodes.find((n) => n.id === id)!;
    // Not stacked: each step on its own row, the branch under its condition.
    expect(new Set(s.getState().definition.nodes.map((n) => `${n.x},${n.y}`)).size).toBe(3);
    expect(at('form').y!).toBeLessThan(at('check').y!);
    expect(at('check').y!).toBeLessThan(at('slack').y!);
    expect(s.getState()).toMatchObject({ dirty: false, canUndo: false });
    // Only some have positions: those keep them, the rest go where the layout puts them, relative to the placed ones.
    const some = base();
    some.nodes.push({ id: 'mail', type: 'email.send', name: 'Mail', settings: {} });
    some.edges.push({ id: 'e3', from: 'slack', to: 'mail' });
    delete some.nodes[2].x;
    delete some.nodes[2].y;
    s.load(some);
    expect(at('form')).toMatchObject({ x: 0, y: 0 });
    expect(at('check')).toMatchObject({ x: 0, y: 130 });
    expect(at('slack').y!).toBeGreaterThan(130);
    expect(at('mail').y!).toBeGreaterThan(at('slack').y!);
    expect(at('mail').x).toBe(at('slack').x);
    expect(s.getState()).toMatchObject({ dirty: false, canUndo: false });
    // A definition that has every position is left as it is.
    s.load(base());
    expect(s.getState().definition.nodes.map((n) => [n.x, n.y])).toEqual(base().nodes.map((n) => [n.x, n.y]));
  });

  it('migrates what it is given and says what changed', () => {
    const s = new EditorStore({ id: 'wf_old', name: 'Old', nodes: [{ id: 'm', type: 'trigger.manual', settings: {} }], edges: [] }, { registry });
    expect(s.getState().definition.schemaVersion).toBe(1);
  });

  it('adds the host’s issues, and survives a host rule that throws', () => {
    const errors: unknown[] = [];
    const s = new EditorStore(base(), { registry, validate: () => [{ nodeId: 'slack', message: 'Only on Pro' }], onHostError: (_a, e) => errors.push(e) });
    expect(s.getState().issues.some((i) => i.host && i.nodeId === 'slack' && i.level === 'error')).toBe(true);
    s.setOptions({
      validate: () => {
        throw new Error('boom');
      },
    });
    expect(s.getState().issues.some((i) => i.host)).toBe(false);
    expect(errors).toHaveLength(1);
  });

  it('flags steps the tenant may not use (LIB-03)', () => {
    const s = new EditorStore(base(), { registry, allowedSteps: ['Triggers', 'Logic'] });
    expect(s.getState().issues.find((i) => i.code === 'step.notAllowed')?.nodeId).toBe('slack');
  });

  it('drops a deleted step from the selection', () => {
    const s = new EditorStore(base(), { registry });
    s.select(['slack', 'check']);
    s.apply(deleteSteps(s.getState().definition, ['slack']));
    expect(s.getState().selection).toEqual(['check']);
  });
});
