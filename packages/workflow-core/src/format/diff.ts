/**
 * Diffs two definitions: steps added, removed, changed — every
 * setting inside them, by path — or only moved, connections added and
 * removed, and changes to the workflow's own fields. Pure; the editor draws
 * it, and its publish warnings build on it.
 */
import { canonicalJson } from './hash';
import { portOf } from './graph';
import type { WorkflowDefinition, WorkflowEdge, WorkflowNode } from './types';

/** One value that differs: where, and what it was and is (undefined when absent). */
export interface ValueChange {
  /** Dotted path, e.g. `settings.conditions.0.right`. */
  path: string;
  before: unknown;
  after: unknown;
}

/** Everything that differs between two definitions. */
export interface DefinitionDiff {
  /** Steps only in the second. */
  added: string[];
  /** Steps only in the first. */
  removed: string[];
  /** Steps in both whose type, name, settings, options or switch differ. */
  changed: Array<{ id: string; changes: ValueChange[] }>;
  /** Steps in both that only moved on the canvas. */
  moved: string[];
  /** Connections, matched by where they go rather than their IDs. */
  edges: { added: WorkflowEdge[]; removed: WorkflowEdge[] };
  /** The workflow's own fields: name, description, settings, notes and groups, saved tests. */
  workflow: ValueChange[];
  /** Whether anything at all differs, moves included. */
  same: boolean;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const equal = (a: unknown, b: unknown) => canonicalJson(a ?? null) === canonicalJson(b ?? null);

/** The paths where two values differ, down through objects and lists. */
export function valueChanges(before: unknown, after: unknown, path = ''): ValueChange[] {
  if (equal(before, after)) return [];
  const at = (k: string | number) => (path ? `${path}.${k}` : String(k));
  if (isObject(before) && isObject(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort().flatMap((k) => valueChanges(before[k], after[k], at(k)));
  }
  if (Array.isArray(before) && Array.isArray(after) && before.length === after.length) return before.flatMap((v, i) => valueChanges(v, after[i], at(i)));
  return [{ path, before, after }];
}

const edgeKey = (e: WorkflowEdge) => `${e.from}\u0000${portOf(e)}\u0000${e.to}`;
/** The parts of a step that change what it does — not where it sits on the canvas. */
export const stepFields = (n: WorkflowNode) => ({ type: n.type, name: n.name, typeVersion: n.typeVersion, settings: n.settings, options: n.options, disabled: n.disabled, meta: n.meta });

/** What changed from `a` to `b`. */
export function diffDefinitions(a: WorkflowDefinition, b: WorkflowDefinition): DefinitionDiff {
  const before = new Map((a.nodes ?? []).map((n) => [n.id, n]));
  const after = new Map((b.nodes ?? []).map((n) => [n.id, n]));
  const added = [...after.keys()].filter((id) => !before.has(id));
  const removed = [...before.keys()].filter((id) => !after.has(id));
  const changed: DefinitionDiff['changed'] = [];
  const moved: string[] = [];
  for (const [id, n] of after) {
    const o = before.get(id);
    if (!o) continue;
    const changes = valueChanges(stepFields(o), stepFields(n));
    if (changes.length) changed.push({ id, changes });
    else if ((o.x ?? 0) !== (n.x ?? 0) || (o.y ?? 0) !== (n.y ?? 0)) moved.push(id);
  }
  const ea = new Map((a.edges ?? []).map((e) => [edgeKey(e), e]));
  const eb = new Map((b.edges ?? []).map((e) => [edgeKey(e), e]));
  const edges = { added: [...eb].filter(([k]) => !ea.has(k)).map(([, e]) => e), removed: [...ea].filter(([k]) => !eb.has(k)).map(([, e]) => e) };
  const own = (d: WorkflowDefinition) => ({ name: d.name, description: d.description, settings: d.settings, layout: d.layout, tests: d.tests, meta: d.meta });
  const workflow = valueChanges(own(a), own(b));
  const same = !added.length && !removed.length && !changed.length && !moved.length && !edges.added.length && !edges.removed.length && !workflow.length;
  return { added, removed, changed, moved, edges, workflow, same };
}
