import { describe, expect, it } from 'vitest';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { leadRouting } from '../test/fixtures';
import { applyChanges, changesBetween, Registers, type CollabOp } from './merge';

/** Two editors from one saved definition: each edits, then they swap ops. */
function pair() {
  const a = new Registers('a');
  const b = new Registers('b');
  let da: WorkflowDefinition = leadRouting();
  let db: WorkflowDefinition = leadRouting();
  const edit = (who: 'a' | 'b', fn: (d: WorkflowDefinition) => WorkflowDefinition): CollabOp[] => {
    const before = who === 'a' ? da : db;
    const after = fn(structuredClone(before));
    if (who === 'a') da = after;
    else db = after;
    return (who === 'a' ? a : b).stamp(changesBetween(before, after));
  };
  const deliver = (to: 'a' | 'b', ops: CollabOp[]) => {
    const won = (to === 'a' ? a : b).accept(ops);
    if (to === 'a') da = applyChanges(da, won);
    else db = applyChanges(db, won);
  };
  return { edit, deliver, get: () => [da, db] as const, a, b };
}
const setting = (d: WorkflowDefinition, id: string, k: string, v: unknown) => ({ ...d, nodes: d.nodes.map((n) => (n.id === id ? { ...n, settings: { ...n.settings, [k]: v } } : n)) });

describe('merging live edits (CNV-20)', () => {
  it('keeps both people’s edits to different settings of one step, and to different steps', () => {
    const p = pair();
    const x = p.edit('a', (d) => setting(d, 'email', 'subject', 'Hi there'));
    const y = p.edit('b', (d) => setting(setting(d, 'email', 'body', 'Welcome!'), 'tag', 'value', 'vip'));
    p.deliver('b', x);
    p.deliver('a', y);
    const [da, db] = p.get();
    expect(da).toEqual(db);
    expect(da.nodes.find((n) => n.id === 'email')!.settings).toMatchObject({ subject: 'Hi there', body: 'Welcome!' });
    expect(da.nodes.find((n) => n.id === 'tag')!.settings.value).toBe('vip');
  });

  it('ends the same everywhere when two people change the same setting at once', () => {
    const p = pair();
    const x = p.edit('a', (d) => setting(d, 'email', 'subject', 'From A'));
    const y = p.edit('b', (d) => setting(d, 'email', 'subject', 'From B'));
    p.deliver('b', x);
    p.deliver('a', y);
    const [da, db] = p.get();
    expect(da).toEqual(db);
    expect(da.nodes.find((n) => n.id === 'email')!.settings.subject).toBe('From B');
  });

  it('adds and deletes steps, connections and notes, and a later edit of a deleted step changes nothing', () => {
    const p = pair();
    const add = p.edit('a', (d) => ({ ...d, nodes: [...d.nodes, { id: 'slack', type: 'slack.message', name: 'Tell sales', settings: { channel: 'C1' }, x: 0, y: 400 }], edges: [...d.edges, { id: 'e9', from: 'email', to: 'slack' }], layout: { notes: [{ id: 'n1', text: 'hi', x: 1, y: 2 }] } }));
    p.deliver('b', add);
    expect(p.get()[1].nodes.find((n) => n.id === 'slack')).toEqual({ id: 'slack', type: 'slack.message', name: 'Tell sales', settings: { channel: 'C1' }, x: 0, y: 400 });
    expect(p.get()[1].layout?.notes).toHaveLength(1);
    const del = p.edit('b', (d) => ({ ...d, nodes: d.nodes.filter((n) => n.id !== 'slack'), edges: d.edges.filter((e) => e.to !== 'slack') }));
    const late = p.edit('a', (d) => setting(d, 'slack', 'channel', 'C2'));
    p.deliver('a', del);
    p.deliver('b', late);
    const [da, db] = p.get();
    expect(da).toEqual(db);
    expect(da.nodes.some((n) => n.id === 'slack')).toBe(false);
  });

  it('brings someone who joins up to date from a snapshot', () => {
    const p = pair();
    p.edit('a', (d) => ({ ...setting(d, 'email', 'subject', 'Joined later'), name: 'Renamed' }));
    const c = new Registers('c');
    const fresh = applyChanges(leadRouting(), c.accept(p.a.snapshot(p.get()[0])));
    expect(fresh.name).toBe('Renamed');
    expect(fresh.nodes.find((n) => n.id === 'email')!.settings.subject).toBe('Joined later');
  });
});

describe('undo with co-editing (CNV-20)', () => {
  it('undoes only your own edit, keeping what someone else changed meanwhile', async () => {
    const { EditorStore } = await import('../editor/store');
    const { createStepRegistry } = await import('@kraftwizard/workflow-core');
    const store = new EditorStore(leadRouting(), { registry: createStepRegistry() });
    const mine = setting(store.getState().definition, 'email', 'subject', 'Mine');
    store.apply(mine);
    store.applyRemote((d) => setting(d, 'tag', 'value', 'Theirs'));
    store.undo();
    const d = store.getState().definition;
    expect(d.nodes.find((n) => n.id === 'email')!.settings.subject).not.toBe('Mine');
    expect(d.nodes.find((n) => n.id === 'tag')!.settings.value).toBe('Theirs');
    store.redo();
    expect(store.getState().definition.nodes.find((n) => n.id === 'tag')!.settings.value).toBe('Theirs');
  });
});
