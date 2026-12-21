import type { ConditionalRule, FieldDefinition } from '../types/schema';
import { getFieldKey } from '../utils/fieldKey';
import { isRecord } from '../utils/valuePath';

/**
 * Values the form derives for itself: computed fields and the values
 * `setValue` rules hold fields at.
 *
 * Both used to be written by an effect in each mounted field. Nothing ordered
 * them or noticed a loop, so `a = b + 1` beside `b = a + 1`, or two `setValue`
 * rules undoing each other, ping-ponged until React threw "Maximum update
 * depth exceeded" and took the page down; a computed list was a new array on
 * every evaluation and never settled; a field not on screen (a later wizard
 * step, a repeater row) was never computed; and computing on mount marked the
 * form dirty and called `onChange`. The store now derives them on every change,
 * in the same state transition, until they settle.
 */

/** Whether a field's value is derived rather than entered. */
export function derivesValue(field: FieldDefinition): boolean {
  return Boolean(field.computed) || hasSetValueRule(field.conditions);
}

function hasSetValueRule(rules: ConditionalRule[] | undefined): boolean {
  return Boolean(
    rules?.some((rule) => rule?.then?.action === 'setValue' || rule?.else?.action === 'setValue')
  );
}

/**
 * Equal for a derived value's purposes: structurally for lists and plain
 * records, so a computed list that comes out the same is the same.
 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
  }
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (isPlainRecord(a) && isPlainRecord(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && sameValue(a[key], b[key]))
    );
  }
  return false;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** A computed field and the references its spec declares it reads. */
export interface ComputedNode {
  key: string;
  field: FieldDefinition;
  /** Resolves a reference in the field's scope to a key there. */
  resolveRef: (ref: string) => string;
  /** Identifies the scope, so references only meet fields of the same one. */
  scope: object;
}

/**
 * The computed fields whose declared dependencies form a cycle, by key.
 *
 * Only declared dependencies can be read without a parser; a cycle through an
 * undeclared one is caught at run time, when the values fail to settle.
 */
export function findComputedCycles(nodes: readonly ComputedNode[]): string[][] {
  const byScope = new Map<object, Map<string, ComputedNode>>();
  for (const node of nodes) {
    let scope = byScope.get(node.scope);
    if (!scope) byScope.set(node.scope, (scope = new Map()));
    scope.set(getFieldKey(node.field), node);
    scope.set(node.field.id, node);
  }

  const edges = new Map<ComputedNode, ComputedNode[]>();
  for (const node of nodes) {
    const scope = byScope.get(node.scope)!;
    const refs = node.field.computed?.dependencies ?? node.field.dependencies ?? [];
    edges.set(
      node,
      refs
        .map((ref) => scope.get(node.resolveRef(ref)) ?? scope.get(ref))
        .filter((target): target is ComputedNode => Boolean(target))
    );
  }

  const cycles: string[][] = [];
  const state = new Map<ComputedNode, 'visiting' | 'done'>();
  const stack: ComputedNode[] = [];
  const visit = (node: ComputedNode) => {
    state.set(node, 'visiting');
    stack.push(node);
    for (const next of edges.get(node) ?? []) {
      if (state.get(next) === 'visiting') {
        cycles.push(stack.slice(stack.indexOf(next)).map((n) => n.key));
      } else if (!state.has(next)) {
        visit(next);
      }
    }
    stack.pop();
    state.set(node, 'done');
  };
  for (const node of nodes) if (!state.has(node)) visit(node);
  return cycles;
}
