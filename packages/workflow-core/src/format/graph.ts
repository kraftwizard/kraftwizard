/**
 * Graph helpers over a definition's nodes and edges. Pure; none of them
 * assume the definition is valid.
 */
import type { WorkflowDefinition, WorkflowEdge, WorkflowNode } from './types';

/** A definition's nodes by ID, with the edges leaving and arriving at each, from {@link indexGraph}. */
export interface GraphIndex {
  byId: Map<string, WorkflowNode>;
  /** Edges leaving each node. */
  out: Map<string, WorkflowEdge[]>;
  /** Edges arriving at each node. */
  in: Map<string, WorkflowEdge[]>;
}

/**
 * Indexes a definition's nodes and edges. The first node with an ID wins, and
 * edges to or from unknown nodes are left out.
 */
export function indexGraph(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>): GraphIndex {
  const byId = new Map<string, WorkflowNode>();
  const out = new Map<string, WorkflowEdge[]>();
  const inn = new Map<string, WorkflowEdge[]>();
  for (const n of def.nodes ?? []) {
    if (n && typeof n.id === 'string' && !byId.has(n.id)) byId.set(n.id, n);
  }
  for (const e of def.edges ?? []) {
    if (!e || !byId.has(e.from) || !byId.has(e.to)) continue;
    if (!out.has(e.from)) out.set(e.from, []);
    if (!inn.has(e.to)) inn.set(e.to, []);
    out.get(e.from)!.push(e);
    inn.get(e.to)!.push(e);
  }
  return { byId, out, in: inn };
}

/** The port an edge leaves from: its `port`, or `out`. */
export const portOf = (edge: WorkflowEdge) => edge.port ?? 'out';

function walk(start: Iterable<string>, next: (id: string) => string[]): Set<string> {
  const seen = new Set<string>();
  const stack = [...start];
  while (stack.length) {
    const id = stack.pop()!;
    for (const n of next(id)) {
      if (!seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return seen;
}

/** Every step reachable from `id`, not including it (unless there is a cycle). */
export function descendants(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, id: string, index = indexGraph(def)): Set<string> {
  return walk([id], (x) => (index.out.get(x) ?? []).map((e) => e.to));
}

/** Every step that can run before `id`. */
export function ancestors(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, id: string, index = indexGraph(def)): Set<string> {
  return walk([id], (x) => (index.in.get(x) ?? []).map((e) => e.from));
}

/**
 * Steps in an order where each comes after every step that leads to it.
 * Steps in a cycle are left out, so `order.length < nodes.length` means a cycle.
 */
export function topoOrder(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, index = indexGraph(def)): string[] {
  const indegree = new Map<string, number>();
  for (const id of index.byId.keys()) indegree.set(id, (index.in.get(id) ?? []).length);
  const queue = [...index.byId.keys()].filter((id) => indegree.get(id) === 0);
  const order: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    for (const e of index.out.get(id) ?? []) {
      const d = indegree.get(e.to)! - 1;
      indegree.set(e.to, d);
      if (d === 0) queue.push(e.to);
    }
  }
  return order;
}

/** The step types that repeat a body: For each and Repeat while. */
export const LOOP_TYPES: readonly string[] = ['logic.loop', 'logic.while'];

/** Whether a step type repeats a body: For each or Repeat while. */
export const isLoopType = (type: string | undefined): boolean => !!type && LOOP_TYPES.includes(type);

/**
 * The steps a loop runs once per item or pass: everything
 * reachable from its `each` output that its Done output doesn't also reach.
 */
export function loopBody(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, loopId: string, index = indexGraph(def)): Set<string> {
  const outs = index.out.get(loopId) ?? [];
  const each = outs.find((e) => e.port === 'each');
  if (!each) return new Set();
  const fromEach = new Set([each.to, ...descendants(def, each.to, index)]);
  const done = outs.find((e) => e.port === 'done');
  const fromDone = done ? new Set([done.to, ...descendants(def, done.to, index)]) : new Set<string>();
  fromEach.delete(loopId);
  return new Set([...fromEach].filter((id) => !fromDone.has(id)));
}

/** The loop (For each or Repeat while) whose body holds `id`, if any. */
export function loopOf(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, id: string, index = indexGraph(def)): string | null {
  for (const n of index.byId.values()) {
    if (isLoopType(n.type) && n.id !== id && loopBody(def, n.id, index).has(id)) return n.id;
  }
  return null;
}
