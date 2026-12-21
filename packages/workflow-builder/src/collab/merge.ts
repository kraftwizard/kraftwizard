/**
 * Merging live edits. A definition is a set of registers — each
 * step's existence and each of its fields, each setting by key, each
 * connection, note, group and saved test, and the workflow's own fields —
 * and each register keeps the last write by Lamport clock, then client ID.
 * Two people editing different settings of one step both keep their edits;
 * the same setting at once ends the same for everyone.
 */
import type { WorkflowDefinition, WorkflowNode } from '@kraftwizard/workflow-core';

/** One register's new value; `undefined` removes it. */
export interface CollabOp {
  path: string[];
  value?: unknown;
  clock: number;
  client: string;
}

type Change = { path: string[]; value?: unknown };

const json = (v: unknown) => JSON.stringify(v ?? null);
const same = (a: unknown, b: unknown) => json(a) === json(b);
const OWN = ['nodes', 'edges', 'layout', 'tests', 'requires'];

function byId<T extends { id: string }>(list: T[] | undefined): Map<string, T> {
  return new Map((list ?? []).map((x) => [x.id, x]));
}

function nodeChanges(id: string, a: WorkflowNode | undefined, b: WorkflowNode | undefined): Change[] {
  if (!b) return a ? [{ path: ['node', id], value: undefined }] : [];
  const out: Change[] = a ? [] : [{ path: ['node', id], value: true }];
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b)].filter((k) => k !== 'id' && k !== 'settings'));
  for (const k of keys) {
    const x = (a as unknown as Record<string, unknown> | undefined)?.[k];
    const y = (b as unknown as Record<string, unknown>)[k];
    if (!a || !same(x, y)) out.push({ path: ['node', id, k], value: y });
  }
  const sa = a?.settings ?? {};
  const sb = b.settings ?? {};
  for (const k of new Set([...Object.keys(sa), ...Object.keys(sb)])) if (!a || !same(sa[k], sb[k])) out.push({ path: ['node', id, 'settings', k], value: sb[k] });
  return out;
}

function listChanges<T extends { id: string }>(kind: string, a: T[] | undefined, b: T[] | undefined): Change[] {
  const ma = byId(a);
  const mb = byId(b);
  const out: Change[] = [];
  for (const id of new Set([...ma.keys(), ...mb.keys()])) if (!same(ma.get(id), mb.get(id))) out.push({ path: [kind, id], value: mb.get(id) });
  return out;
}

/** The register changes that turn `a` into `b`. */
export function changesBetween(a: WorkflowDefinition, b: WorkflowDefinition): Change[] {
  const out: Change[] = [];
  const na = byId(a.nodes);
  const nb = byId(b.nodes);
  for (const id of new Set([...na.keys(), ...nb.keys()])) out.push(...nodeChanges(id, na.get(id), nb.get(id)));
  out.push(...listChanges('edge', a.edges, b.edges), ...listChanges('note', a.layout?.notes, b.layout?.notes), ...listChanges('group', a.layout?.groups, b.layout?.groups), ...listChanges('test', a.tests, b.tests));
  const wa = a as unknown as Record<string, unknown>;
  const wb = b as unknown as Record<string, unknown>;
  for (const k of new Set([...Object.keys(wa), ...Object.keys(wb)])) if (!OWN.includes(k) && !same(wa[k], wb[k])) out.push({ path: ['wf', k], value: wb[k] });
  return out;
}

function upsert<T extends { id: string }>(list: T[] | undefined, id: string, value: unknown): T[] {
  const rest = (list ?? []).filter((x) => x.id !== id);
  if (value === undefined) return rest;
  const at = (list ?? []).findIndex((x) => x.id === id);
  const next = [...(list ?? [])];
  if (at === -1) return [...rest, value as T];
  next[at] = value as T;
  return next;
}

/** A definition with register changes applied. A field of a step that isn't there is dropped. */
export function applyChanges(def: WorkflowDefinition, changes: Change[]): WorkflowDefinition {
  let d: WorkflowDefinition = { ...def, nodes: [...def.nodes], edges: [...def.edges] };
  const layout = () => ({ ...(d.layout ?? {}) });
  for (const { path, value } of changes) {
    const [kind, id, field, key] = path;
    if (kind === 'node') {
      const at = d.nodes.findIndex((n) => n.id === id);
      if (path.length === 2) {
        if (value === undefined) d.nodes = d.nodes.filter((n) => n.id !== id);
        else if (at === -1) d.nodes = [...d.nodes, { id, type: '', settings: {} }];
        continue;
      }
      if (at === -1) continue;
      const n = { ...d.nodes[at] } as unknown as Record<string, unknown>;
      if (field === 'settings') {
        const s = { ...(n.settings as Record<string, unknown>) };
        if (value === undefined) delete s[key];
        else s[key] = value;
        n.settings = s;
      } else if (value === undefined) delete n[field];
      else n[field] = value;
      d.nodes[at] = n as unknown as WorkflowNode;
    } else if (kind === 'edge') d.edges = upsert(d.edges, id, value);
    else if (kind === 'note' || kind === 'group') {
      const l = layout();
      const k = kind === 'note' ? 'notes' : 'groups';
      (l as Record<string, unknown>)[k] = upsert((l as Record<string, Array<{ id: string }>>)[k], id, value);
      if (!(l as Record<string, unknown[]>)[k].length) delete (l as Record<string, unknown>)[k];
      const { layout: _old, ...rest } = d;
      void _old;
      d = Object.keys(l).length ? { ...rest, layout: l } : (rest as WorkflowDefinition);
    } else if (kind === 'test') {
      const tests = upsert(d.tests, id, value);
      const { tests: _old, ...rest } = d;
      void _old;
      d = tests.length ? { ...rest, tests } : (rest as WorkflowDefinition);
    } else if (kind === 'wf') {
      const w = { ...d } as unknown as Record<string, unknown>;
      if (value === undefined) delete w[id];
      else w[id] = value;
      d = w as unknown as WorkflowDefinition;
    }
  }
  return d;
}

/** Each register's last write, and this client's Lamport clock. */
export class Registers {
  private last = new Map<string, { clock: number; client: string }>();
  clock = 0;
  constructor(readonly client: string) {}

  /** Stamps local changes as ops to send. */
  stamp(changes: Change[]): CollabOp[] {
    return changes.map((c) => {
      const op = { ...c, clock: ++this.clock, client: this.client };
      this.last.set(c.path.join('\u0000'), { clock: op.clock, client: op.client });
      return op;
    });
  }

  /** The remote ops that win over what this client has, in order; the clock moves past them all. */
  accept(ops: CollabOp[]): CollabOp[] {
    const won: CollabOp[] = [];
    for (const op of ops) {
      this.clock = Math.max(this.clock, op.clock);
      const k = op.path.join('\u0000');
      const cur = this.last.get(k);
      if (cur && (cur.clock > op.clock || (cur.clock === op.clock && cur.client >= op.client))) continue;
      this.last.set(k, { clock: op.clock, client: op.client });
      won.push(op);
    }
    return won;
  }

  /** Every register this client has written or accepted, as ops carrying the definition's current values — for someone who just joined. */
  snapshot(def: WorkflowDefinition): CollabOp[] {
    const now = new Map(changesBetween({ ...def, nodes: [], edges: [], layout: undefined, tests: undefined, name: '', id: def.id } as WorkflowDefinition, def).map((c) => [c.path.join('\u0000'), c.value]));
    // A step's existence before its fields, so the fields have somewhere to go.
    const ops = [...this.last].map(([k, v]) => ({ path: k.split('\u0000'), value: now.get(k), ...v }));
    return ops.sort((x, y) => Number(!(x.path[0] === 'node' && x.path.length === 2)) - Number(!(y.path[0] === 'node' && y.path.length === 2)));
  }
}
