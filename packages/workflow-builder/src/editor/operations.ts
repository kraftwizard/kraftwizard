/**
 * Edits to a definition, as pure functions: each takes a definition and
 * returns a new one (or a refusal), never changing its input. The store
 * wraps them with history; tests call them directly.
 *
 * @module
 */
import {
  descendants,
  indexGraph,
  portOf,
  portsOf,
  RESERVED_NAMESPACES,
  topoOrder,
  type CanvasGroup,
  type CanvasLayout,
  type CanvasNote,
  type StepManifest,
  type StepRegistry,
  type WorkflowDefinition,
  type WorkflowEdge,
  type WorkflowNode,
} from '@kraftwizard/workflow-core';
import { functionNames, workflowFunctions } from '@kraftwizard/expressions';

export const NODE_W = 240;
export const NODE_H = 64;
export const ROW = 130;
const GRID = 10;
const snap = (v: number) => Math.round(v / GRID) * GRID;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
// New step IDs avoid every function's name, those added since the first release too, so no new step hides one (MAP-03, MAP-04).
const RESERVED = new Set<string>([...RESERVED_NAMESPACES, ...functionNames, ...Object.keys(workflowFunctions)]);

let edgeSeq = 0;
export const newEdgeId = () => `e${Date.now().toString(36)}${(++edgeSeq).toString(36)}`;

export type Refusal = { ok: false; reason: 'cycle' | 'toTrigger' | 'used' | 'self' | 'missing' | 'readOnly' | 'notAllowed' | 'oneTrigger' | 'fromEnd'; detail?: string };
export type Result<T> = { ok: true; definition: WorkflowDefinition; value: T } | Refusal;

export const isTrigger = (registry: StepRegistry, type: string) => !!registry.get(type)?.trigger;

/** A readable step ID for a type, unique in the definition: `slack`, `slack2`…. */
export function uniqueId(def: WorkflowDefinition, type: string, taken: Set<string> = new Set()): string {
  const [a, b] = type.split('.');
  const base = type === 'trigger.form' ? 'form' : ['trigger', 'logic', 'ai', 'util', 'flow'].includes(a) ? (b === 'loop' ? 'each' : b) : a === 'sheets' ? 'sheet' : a;
  const ids = new Set([...def.nodes.map((n) => n.id), ...taken]);
  let id = base.replace(/[^A-Za-z0-9_]/g, '') || 'step';
  let i = 2;
  while (ids.has(id) || RESERVED.has(id)) id = `${base}${i++}`;
  return id;
}

export function uniqueName(def: WorkflowDefinition, name: string): string {
  const names = new Set(def.nodes.map((n) => n.name));
  if (!names.has(name)) return name;
  let i = 2;
  while (names.has(`${name} ${i}`)) i++;
  return `${name} ${i}`;
}

function defaultsOf(m: StepManifest): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of m.settings) if (f.defaultValue !== undefined) out[f.name] = clone(f.defaultValue);
  return out;
}

export function createNode(def: WorkflowDefinition, registry: StepRegistry, type: string, x: number, y: number, label?: string): WorkflowNode {
  const m = registry.get(type);
  if (!m) throw new Error(`Unknown step type ${type}`);
  return { id: uniqueId(def, type), type, name: uniqueName(def, label ?? m.label), settings: defaultsOf(m), x: snap(x), y: snap(y) };
}

const usedPort = (def: WorkflowDefinition, from: string, port: string, to?: string) => def.edges.find((e) => e.from === from && portOf(e) === port && (!to || e.to === to));

/** Whether connecting `from` to `to` would create a cycle. */
export const wouldCycle = (def: WorkflowDefinition, from: string, to: string) => from === to || descendants(def, to).has(from);

/**
 * Connects an output to a step. An output that already leads
 * somewhere gains a parallel branch; the same connection twice, a
 * cycle, a connection into the trigger, or one out of a step that finishes
 * the run is refused.
 */
export function connect(def: WorkflowDefinition, registry: StepRegistry, from: string, port: string, to: string): Result<WorkflowEdge> {
  const target = def.nodes.find((n) => n.id === to);
  if (!target || !def.nodes.some((n) => n.id === from)) return { ok: false, reason: 'missing' };
  if (from === to) return { ok: false, reason: 'self' };
  if (isTrigger(registry, target.type)) return { ok: false, reason: 'toTrigger' };
  // A step with no outputs, such as End, finishes the run: nothing follows it, not even on error (FLW-05).
  const source = def.nodes.find((n) => n.id === from)!;
  const sm = registry.get(source.type);
  if (sm && !sm.trigger && !portsOf(sm, source.settings).length) return { ok: false, reason: 'fromEnd', detail: from };
  if (wouldCycle(def, from, to)) return { ok: false, reason: 'cycle' };
  const used = usedPort(def, from, port, to);
  if (used) return { ok: false, reason: 'used', detail: used.to };
  const d = clone(def);
  const edge: WorkflowEdge = { id: newEdgeId(), from, to, ...(port !== 'out' ? { port } : {}) };
  d.edges.push(edge);
  return { ok: true, definition: d, value: edge };
}

/** Moves every step reachable from `fromId` down by `dy`. */
function shiftDown(def: WorkflowDefinition, fromId: string, dy: number): void {
  const ids = new Set([fromId, ...descendants(def, fromId)]);
  for (const n of def.nodes) if (ids.has(n.id)) n.y = (n.y ?? 0) + dy;
}

/** Inserts a new step into a connection. */
export function insertOnEdge(def: WorkflowDefinition, registry: StepRegistry, edgeId: string, type: string): Result<WorkflowNode> {
  const e = def.edges.find((x) => x.id === edgeId);
  if (!e) return { ok: false, reason: 'missing' };
  if (isTrigger(registry, type)) return { ok: false, reason: 'toTrigger' };
  const d = clone(def);
  const b = d.nodes.find((n) => n.id === e.to)!;
  const at = { x: b.x ?? 0, y: b.y ?? 0 };
  shiftDown(d, b.id, ROW);
  const node = createNode(d, registry, type, at.x, at.y);
  d.nodes.push(node);
  d.edges = d.edges.filter((x) => x.id !== e.id);
  d.edges.push({ id: newEdgeId(), from: e.from, to: node.id, ...(e.port && e.port !== 'out' ? { port: e.port } : {}) });
  const first = portsOf(registry.get(type)!, node.settings)[0];
  if (first) d.edges.push({ id: newEdgeId(), from: node.id, to: b.id, ...(first.id !== 'out' ? { port: first.id } : {}) });
  return { ok: true, definition: d, value: node };
}

/**
 * Adds a step after another, on a free output — or into its connection when
 * every output is used, unless `branch` asks for a parallel branch beside it.
 */
export function addAfter(def: WorkflowDefinition, registry: StepRegistry, fromId: string, type: string, port?: string, branch = false): Result<WorkflowNode> {
  const a = def.nodes.find((n) => n.id === fromId);
  const m = a && registry.get(a.type);
  if (!a || !m) return addFree(def, registry, type);
  if (isTrigger(registry, type)) return { ok: false, reason: 'toTrigger' };
  const ports = portsOf(m, a.settings);
  if (!ports.length) return addFree(def, registry, type, { x: (a.x ?? 0) + NODE_W / 2, y: (a.y ?? 0) + ROW + NODE_H / 2 });
  const outs = def.edges.filter((e) => e.from === a.id);
  const free = ports.find((p) => (!port || p.id === port) && !outs.some((e) => portOf(e) === p.id));
  if (!free && outs.length && !(branch && port)) return insertOnEdge(def, registry, (outs.find((e) => !port || portOf(e) === port) ?? outs[0]).id, type);
  const p = free ?? ports.find((x) => x.id === port) ?? ports[0];
  const i = ports.indexOf(p);
  // A parallel branch goes to the right of the steps the output already leads to.
  const beside = free ? [] : outs.filter((e) => portOf(e) === p.id).map((e) => def.nodes.find((n) => n.id === e.to)?.x ?? 0);
  const dx = beside.length ? Math.max(...beside) - (a.x ?? 0) + 190 : ports.length === 1 ? 0 : (i - (ports.length - 1) / 2) * 190;
  const d = clone(def);
  const node = createNode(d, registry, type, (a.x ?? 0) + dx, (a.y ?? 0) + ROW + (ports.length > 1 ? 20 : 0));
  d.nodes.push(node);
  d.edges.push({ id: newEdgeId(), from: a.id, to: node.id, ...(p.id !== 'out' ? { port: p.id } : {}) });
  return { ok: true, definition: d, value: node };
}

/** Adds a step on its own at a canvas point, joining it to a step just above with a free output. */
export function addFree(def: WorkflowDefinition, registry: StepRegistry, type: string, at?: { x: number; y: number }): Result<WorkflowNode> {
  if (isTrigger(registry, type) && def.nodes.some((n) => isTrigger(registry, n.type))) return { ok: false, reason: 'oneTrigger' };
  const d = clone(def);
  const pt = at ?? { x: NODE_W / 2, y: NODE_H / 2 };
  const node = createNode(d, registry, type, pt.x - NODE_W / 2, pt.y - NODE_H / 2);
  d.nodes.push(node);
  if (!isTrigger(registry, type)) {
    const above = d.nodes
      .filter((n) => n.id !== node.id && portsOf(registry.get(n.type) ?? ({ ports: [] } as unknown as StepManifest), n.settings).length === 1 && !d.edges.some((e) => e.from === n.id))
      .map((n) => ({ n, dy: node.y! - ((n.y ?? 0) + NODE_H), dx: Math.abs((n.x ?? 0) - node.x!) }))
      .filter((c) => c.dy > 10 && c.dy < 220 && c.dx < 170)
      .sort((p, q) => p.dy - q.dy)[0];
    if (above) d.edges.push({ id: newEdgeId(), from: above.n.id, to: node.id });
  } else {
    const top = d.nodes.filter((n) => n.id !== node.id && !d.edges.some((e) => e.to === n.id)).sort((p, q) => (p.y ?? 0) - (q.y ?? 0))[0];
    if (top && (top.y ?? 0) > node.y!) d.edges.push({ id: newEdgeId(), from: node.id, to: top.id });
  }
  return { ok: true, definition: d, value: node };
}

/** Deletes steps. A simple chain A → (deleted) → C becomes A → C. */
export function deleteSteps(def: WorkflowDefinition, ids: string[]): WorkflowDefinition {
  const d = clone(def);
  for (const id of ids) {
    const inc = d.edges.filter((e) => e.to === id);
    const out = d.edges.filter((e) => e.from === id);
    d.edges = d.edges.filter((e) => e.from !== id && e.to !== id);
    if (inc.length === 1 && out.length === 1 && !usedPort(d, inc[0].from, portOf(inc[0])) && !ids.includes(out[0].to)) {
      d.edges.push({ id: newEdgeId(), from: inc[0].from, to: out[0].to, ...(inc[0].port ? { port: inc[0].port } : {}) });
    }
    d.nodes = d.nodes.filter((n) => n.id !== id);
  }
  // Groups lose the steps that are gone; an empty group goes too (CNV-19).
  const groups = d.layout?.groups?.map((g) => ({ ...g, nodes: g.nodes.filter((n) => !ids.includes(n)) })).filter((g) => g.nodes.length);
  return d.layout?.groups ? withLayout(d, { ...d.layout, groups }) : d;
}

/* ------------------------------ notes and groups (CNV-19) ------------------------------ */

let layoutSeq = 0;
const layoutId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(++layoutSeq).toString(36)}`;

/** The definition with its layout replaced, dropping empty lists and an empty layout. */
export function withLayout(def: WorkflowDefinition, layout: CanvasLayout): WorkflowDefinition {
  const l: CanvasLayout = { ...layout };
  if (!l.notes?.length) delete l.notes;
  if (!l.groups?.length) delete l.groups;
  const { layout: _old, ...rest } = def;
  void _old;
  return Object.keys(l).length ? { ...rest, layout: l } : rest;
}

/** Adds a sticky note at a canvas point. */
export function addNote(def: WorkflowDefinition, at: { x: number; y: number }, text = ''): { definition: WorkflowDefinition; note: CanvasNote } {
  const note: CanvasNote = { id: layoutId('n'), text, x: snap(at.x), y: snap(at.y), width: 220, height: 120, color: 'yellow' };
  return { definition: withLayout(def, { ...def.layout, notes: [...(def.layout?.notes ?? []), note] }), note };
}

/** Changes a note's text, place, size or colour. */
export function updateNote(def: WorkflowDefinition, id: string, patch: Partial<Omit<CanvasNote, 'id'>>): WorkflowDefinition {
  return withLayout(def, { ...def.layout, notes: (def.layout?.notes ?? []).map((n) => (n.id === id ? { ...n, ...patch } : n)) });
}

export function deleteNote(def: WorkflowDefinition, id: string): WorkflowDefinition {
  return withLayout(def, { ...def.layout, notes: (def.layout?.notes ?? []).filter((n) => n.id !== id) });
}

/** Frames steps in a new group; a step leaves any group it was in. */
export function groupSteps(def: WorkflowDefinition, ids: string[], label: string): { definition: WorkflowDefinition; group: CanvasGroup } | null {
  const steps = ids.filter((id) => def.nodes.some((n) => n.id === id));
  if (!steps.length) return null;
  const group: CanvasGroup = { id: layoutId('g'), label, nodes: steps, color: 'blue' };
  const others = (def.layout?.groups ?? []).map((g) => ({ ...g, nodes: g.nodes.filter((n) => !steps.includes(n)) })).filter((g) => g.nodes.length);
  return { definition: withLayout(def, { ...def.layout, groups: [...others, group] }), group };
}

export function updateGroup(def: WorkflowDefinition, id: string, patch: Partial<Omit<CanvasGroup, 'id'>>): WorkflowDefinition {
  return withLayout(def, { ...def.layout, groups: (def.layout?.groups ?? []).map((g) => (g.id === id ? { ...g, ...patch } : g)) });
}

/** Removes a group's frame; its steps stay. */
export function ungroup(def: WorkflowDefinition, id: string): WorkflowDefinition {
  return withLayout(def, { ...def.layout, groups: (def.layout?.groups ?? []).filter((g) => g.id !== id) });
}

export function duplicateStep(def: WorkflowDefinition, registry: StepRegistry, id: string): Result<WorkflowNode> {
  const n = def.nodes.find((x) => x.id === id);
  if (!n) return { ok: false, reason: 'missing' };
  if (isTrigger(registry, n.type)) return { ok: false, reason: 'oneTrigger' };
  const d = clone(def);
  const copy: WorkflowNode = { ...clone(n), id: uniqueId(d, n.type), name: uniqueName(d, `${n.name ?? n.id} copy`), x: (n.x ?? 0) + 30, y: (n.y ?? 0) + 30 };
  d.nodes.push(copy);
  return { ok: true, definition: d, value: copy };
}

/* ------------------------------ copy and paste ------------------------------ */

export interface Clipboard {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export function copySteps(def: WorkflowDefinition, ids: string[]): Clipboard {
  const set = new Set(ids);
  return { nodes: clone(def.nodes.filter((n) => set.has(n.id))), edges: clone(def.edges.filter((e) => set.has(e.from) && set.has(e.to))) };
}

/**
 * Pastes steps with fresh IDs, rewriting `{{oldId…}}` references between
 * them. Steps the tenant may not use, and a second trigger, are left
 * out and reported.
 */
export function paste(def: WorkflowDefinition, registry: StepRegistry, clip: Clipboard, allowed: Set<string> | null): Result<{ ids: string[]; refused: string[] }> {
  const hasTrigger = def.nodes.some((n) => isTrigger(registry, n.type));
  const refused: string[] = [];
  const src = clip.nodes.filter((n) => {
    if (!registry.get(n.type) || (allowed && !allowed.has(n.type))) {
      refused.push(n.type);
      return false;
    }
    return !(isTrigger(registry, n.type) && hasTrigger);
  });
  const d = clone(def);
  const map: Record<string, string> = {};
  const taken = new Set<string>();
  for (const n of src) {
    map[n.id] = uniqueId(d, n.type, taken);
    taken.add(map[n.id]);
  }
  const rewrite = (v: unknown): unknown =>
    typeof v === 'string'
      ? v.replace(/\{\{\s*([A-Za-z_]\w*)/g, (m, root: string) => (map[root] ? m.replace(root, map[root]) : m))
      : Array.isArray(v)
        ? v.map(rewrite)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rewrite(x)]))
          : v;
  for (const n of src) d.nodes.push({ ...clone(n), id: map[n.id], name: uniqueName(d, n.name ?? n.id), settings: rewrite(n.settings) as Record<string, unknown>, x: (n.x ?? 0) + 40, y: (n.y ?? 0) + 40 });
  for (const e of clip.edges) if (map[e.from] && map[e.to]) d.edges.push({ ...clone(e), id: newEdgeId(), from: map[e.from], to: map[e.to] });
  return { ok: true, definition: d, value: { ids: src.map((n) => map[n.id]), refused: [...new Set(refused)] } };
}

/* ---------------------------------- tidy ---------------------------------- */

/** A layered layout, top to bottom, branches side by side in port order. */
export function tidy(def: WorkflowDefinition, registry: StepRegistry): WorkflowDefinition {
  if (!def.nodes.length) return def;
  const d = clone(def);
  const index = indexGraph(d);
  const order = topoOrder(d, index);
  const rank: Record<string, number> = {};
  const incoming = (id: string) => index.in.get(id) ?? [];
  for (const id of order) rank[id] = Math.max(0, ...incoming(id).map((e) => (rank[e.from] ?? -1) + 1));
  for (const n of d.nodes) rank[n.id] ??= 0;
  const primary: Record<string, string> = {};
  for (const id of order) {
    const inc = [...incoming(id)].sort((a, b) => order.indexOf(a.from) - order.indexOf(b.from));
    if (inc[0]) primary[id] = inc[0].from;
  }
  const kids = (id: string) => {
    const n = index.byId.get(id)!;
    const ports = registry.get(n.type) ? portsOf(registry.get(n.type)!, n.settings).map((p) => p.id) : ['out'];
    // Ports in their order; an error branch (RUN-30) goes last.
    const rank = (e: WorkflowEdge) => (ports.includes(portOf(e)) ? ports.indexOf(portOf(e)) : ports.length);
    return (index.out.get(id) ?? []).filter((e) => primary[e.to] === id).sort((a, b) => rank(a) - rank(b)).map((e) => e.to);
  };
  const ux: Record<string, number> = {};
  let cursor = 0;
  const place = (id: string): void => {
    const ch = kids(id);
    if (!ch.length) {
      ux[id] = cursor++;
      return;
    }
    ch.forEach(place);
    ux[id] = (ux[ch[0]] + ux[ch[ch.length - 1]]) / 2;
  };
  d.nodes
    .filter((n) => !primary[n.id])
    .sort((a, b) => Number(isTrigger(registry, b.type)) - Number(isTrigger(registry, a.type)))
    .forEach((n) => place(n.id));
  // A step with several parents sits under the middle of them.
  for (const id of order) {
    const inc = incoming(id);
    if (inc.length > 1) ux[id] = inc.reduce((s, e) => s + (ux[e.from] ?? 0), 0) / inc.length;
  }
  const GAP = NODE_W + 50;
  const byRank: Record<number, string[]> = {};
  for (const n of d.nodes) (byRank[rank[n.id]] ??= []).push(n.id);
  for (const ids of Object.values(byRank)) {
    ids.sort((a, b) => ux[a] - ux[b]);
    for (let i = 1; i < ids.length; i++) if ((ux[ids[i]] - ux[ids[i - 1]]) * GAP < NODE_W + 40) ux[ids[i]] = ux[ids[i - 1]] + (NODE_W + 40) / GAP;
  }
  const trigger = d.nodes.find((n) => isTrigger(registry, n.type)) ?? d.nodes[0];
  const base = ux[trigger.id] ?? 0;
  for (const n of d.nodes) {
    n.x = snap((ux[n.id] - base) * GAP);
    n.y = rank[n.id] * (ROW + 10);
  }
  return d;
}

const placed = (n: WorkflowNode) => typeof n.x === 'number' && typeof n.y === 'number' && Number.isFinite(n.x) && Number.isFinite(n.y);

/**
 * Gives every step without a position the place {@link tidy} would, moved
 * with the nearest connected step that has one, so steps with positions keep
 * them. A part of the graph with no placed step goes to the right of the
 * rest. The definition itself when every step has a position.
 */
export function placeMissing(def: WorkflowDefinition, registry: StepRegistry): WorkflowDefinition {
  if (def.nodes.every(placed)) return def;
  const laid = tidy(def, registry);
  if (!def.nodes.some(placed)) return laid;
  const auto = new Map(laid.nodes.map((n) => [n.id, { x: n.x!, y: n.y! }]));
  const known = new Map(def.nodes.filter(placed).map((n) => [n.id, { x: n.x!, y: n.y! }]));
  const near = new Map<string, string[]>();
  for (const e of def.edges) {
    near.set(e.from, [...(near.get(e.from) ?? []), e.to]);
    near.set(e.to, [...(near.get(e.to) ?? []), e.from]);
  }
  /** The closest step with a position, breadth first along connections either way. */
  const anchor = (id: string): string | null => {
    const seen = new Set([id]);
    for (let q = [id]; q.length; ) {
      const next: string[] = [];
      for (const x of q)
        for (const y of near.get(x) ?? []) {
          if (seen.has(y)) continue;
          if (known.has(y)) return y;
          seen.add(y);
          next.push(y);
        }
      q = next;
    }
    return null;
  };
  const right = Math.max(...[...known.values()].map((p) => p.x)) + NODE_W + 60;
  const top = Math.min(...[...known.values()].map((p) => p.y));
  const loose = def.nodes.filter((n) => !placed(n) && !anchor(n.id));
  const looseX = Math.min(...loose.map((n) => auto.get(n.id)!.x));
  const looseY = Math.min(...loose.map((n) => auto.get(n.id)!.y));
  const taken = [...known.values()];
  const free = (p: { x: number; y: number }) => !taken.some((q) => Math.abs(q.x - p.x) < NODE_W && Math.abs(q.y - p.y) < NODE_H + 20);
  const nodes = def.nodes.map((n) => {
    if (placed(n)) return n;
    const a = anchor(n.id);
    const own = auto.get(n.id)!;
    const p = a ? { x: own.x + known.get(a)!.x - auto.get(a)!.x, y: own.y + known.get(a)!.y - auto.get(a)!.y } : { x: own.x - looseX + right, y: own.y - looseY + top };
    // Never on top of a step that is already there.
    for (let i = 0; i < 50 && !free(p); i++) p.y += ROW;
    taken.push(p);
    return { ...n, x: snap(p.x), y: snap(p.y) };
  });
  return { ...def, nodes };
}
