import type { FieldDefinition, FormSchema } from '@kraftwizard/forms-core';
import { componentRegistry, isInputType } from '@kraftwizard/forms-core';
import { appendToContainer, findPath, getAtPath, slugifyName, uniqueName } from './paths';

/**
 * Where a field is being put.
 *
 * - `{ parentId, index }` — inside a container (or the top level when
 *   `parentId` is `null`), at an index; omit `index` to append.
 * - `{ anchorId, position }` — immediately before or after another field, at
 *   that field's depth. Moves resolve the anchor *after* removing the moving
 *   field, so the result never depends on shifted indices.
 */
export type InsertTarget =
  | { parentId: string | null; index?: number }
  | { anchorId: string; position: 'before' | 'after' };

interface Resolved {
  parentId: string | null;
  index: number;
}

const descriptorOf = (type: string) => componentRegistry.get(type);

function childrenOf(fields: FieldDefinition[], parentId: string | null): FieldDefinition[] {
  if (parentId === null) return fields;
  const path = findPath(fields, parentId);
  return (path && getAtPath(fields, path)?.children) || [];
}

/**
 * Where clicking a palette item puts the new field.
 *
 * - Nothing selected: the end of the form.
 * - A container the user selected: inside it, at the end.
 * - Anything else: directly after the selection, at its depth.
 *
 * "The user selected" matters. Every insert selects the new field, so after
 * adding a Panel the Panel is selected — and the next click used to go
 * *inside* it, then inside the field after that, nesting each new field one
 * level deeper than the user meant. Only a container the user chose by
 * clicking it receives children; one that is selected because it was just
 * added gets its next sibling instead.
 */
export function clickInsertTarget(
  fields: FieldDefinition[],
  selectedId: string | null,
  selectionSource: 'user' | 'insert' | null
): InsertTarget {
  const path = selectedId ? findPath(fields, selectedId) : undefined;
  const selected = path ? getAtPath(fields, path) : undefined;
  if (!selected) return { parentId: null };
  if (descriptorOf(selected.type)?.isContainer && selectionSource === 'user') {
    return { parentId: selected.id };
  }
  return { anchorId: selected.id, position: 'after' };
}

/** Turn a target into a concrete parent and index against `fields`. */
export function resolveTarget(fields: FieldDefinition[], target: InsertTarget): Resolved | null {
  if ('anchorId' in target) {
    const path = findPath(fields, target.anchorId);
    if (!path) return null;
    const parentPath = path.slice(0, -1);
    const parent = parentPath.length ? getAtPath(fields, parentPath) : null;
    return {
      parentId: parent?.id ?? null,
      index: path[path.length - 1] + (target.position === 'after' ? 1 : 0),
    };
  }
  // A container that is not in the form is nowhere to put anything.
  if (target.parentId !== null && !findPath(fields, target.parentId)) return null;
  const siblings = childrenOf(fields, target.parentId);
  const index = target.index ?? siblings.length;
  return { parentId: target.parentId, index: Math.max(0, Math.min(index, siblings.length)) };
}

/**
 * A deep copy of plain data — objects and arrays — sharing anything else
 * (a function, a React element) as it is. `structuredClone` is missing from
 * browsers the package's ES2020 target still covers, and throws on a
 * function in a type's default props.
 */
function clonePlain<T>(value: T): T {
  if (Array.isArray(value)) return value.map(clonePlain) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, clonePlain(inner)])) as T;
  }
  return value;
}

/**
 * A new field of `type`, with the children its descriptor says it starts
 * with — a Tabs arrives with a first tab, a Columns with its columns — so a
 * freshly placed container is usable rather than an empty shell.
 */
export function createField(
  type: string,
  props: Record<string, unknown> | undefined,
  makeId: () => string
): FieldDefinition {
  const descriptor = descriptorOf(type);
  // Cloned so no two fields — and no field and the registry default — ever
  // share an options array or other nested object.
  const ownProps = clonePlain(props ?? descriptor?.defaultProps ?? { label: descriptor?.label ?? type });
  const field: FieldDefinition = { id: makeId(), type, props: ownProps };

  const starters = descriptor?.starterChildren?.(ownProps) ?? [];
  if (starters.length) {
    field.children = starters.map((starter) =>
      createField(
        starter.type,
        { ...(descriptorOf(starter.type)?.defaultProps ?? {}), ...(starter.props ?? {}) },
        makeId
      )
    );
  }
  return field;
}

function insertAt(
  fields: FieldDefinition[],
  parentId: string | null,
  index: number | undefined,
  node: FieldDefinition
): FieldDefinition[] {
  if (parentId === null) {
    const next = [...fields];
    next.splice(index ?? next.length, 0, node);
    return next;
  }
  return appendToContainer(fields, parentId, node, index);
}

/**
 * Insert `node`, honouring the structural rules its descriptors declare.
 *
 * 1. A type with `allowedParentTypes` (a Tab, a Wizard Step, a Column) is only
 *    meaningful inside one of those. Dropped anywhere else it joins the
 *    nearest such ancestor, or — with none — is wrapped in a new one, rather
 *    than becoming an orphan that renders as nothing.
 * 2. A container with `allowedChildTypes` (Tabs, Wizard, Columns) renders
 *    only those. Any other field is routed into the last child of an allowed
 *    type that holds fields, creating one if there is none. Previously the
 *    field was saved and never shown — the user dropped again, and again,
 *    building up hidden fields — and a field dropped in the gap between two
 *    columns sat beside them, turning the columns into a grid of cells.
 */
export function insertWithRules(
  fields: FieldDefinition[],
  node: FieldDefinition,
  target: InsertTarget,
  makeId: () => string
): FieldDefinition[] {
  const resolved = resolveTarget(fields, target) ?? { parentId: null, index: fields.length };
  let { parentId } = resolved;
  let index: number | undefined = resolved.index;
  let placed = node;

  const needs = descriptorOf(node.type)?.allowedParentTypes;
  if (needs?.length) {
    const parentType = parentId ? getAtPath(fields, findPath(fields, parentId) ?? [])?.type : undefined;
    if (!parentType || !needs.includes(parentType)) {
      const ancestor = parentId ? nearestAncestorOfType(fields, parentId, needs) : null;
      if (ancestor) {
        // e.g. a Tab dropped among a tab's fields becomes the next tab.
        parentId = ancestor.id;
        index = ancestor.childIndex + 1;
      } else {
        const wrapper = createField(needs[0], undefined, makeId);
        placed = { ...wrapper, children: [node] };
      }
    }
  }

  if (parentId) {
    const parent = getAtPath(fields, findPath(fields, parentId) ?? []);
    const allowed = parent ? descriptorOf(parent.type)?.allowedChildTypes : undefined;
    if (parent && allowed?.length && !allowed.includes(placed.type)) {
      // A Header Cell is allowed in Columns but holds no fields.
      const hosts = (parent.children ?? []).filter(
        (child) => allowed.includes(child.type) && descriptorOf(child.type)?.isContainer === true
      );
      let host = hosts[hosts.length - 1];
      if (!host) {
        host = { ...createField(allowed[0], undefined, makeId), children: [] };
        fields = appendToContainer(fields, parent.id, host);
      }
      return appendToContainer(fields, host.id, placed);
    }
  }

  return insertAt(fields, parentId, index, placed);
}

/**
 * The closest field strictly above `fromId` whose type is in `types`, with
 * the index of its child that leads back down to `fromId`.
 */
function nearestAncestorOfType(
  fields: FieldDefinition[],
  fromId: string,
  types: string[]
): { id: string; childIndex: number } | null {
  const path = findPath(fields, fromId);
  if (!path) return null;
  for (let depth = path.length - 1; depth >= 1; depth--) {
    const ancestor = getAtPath(fields, path.slice(0, depth));
    if (ancestor && types.includes(ancestor.type)) {
      return { id: ancestor.id, childIndex: path[depth] };
    }
  }
  return null;
}

/**
 * Give every field in `node`'s subtree that lacks one a unique `name`, taking
 * `fields` (the rest of the form) into account. Returns the named subtree.
 */
export function nameSubtree(
  node: FieldDefinition,
  schema: FormSchema,
  taken: FieldDefinition[] = []
): FieldDefinition {
  const assign = (field: FieldDefinition): FieldDefinition => {
    const descriptor = descriptorOf(field.type);
    // Only a field that holds a value needs a key. Layout and display
    // fields took names too, so a Panel labelled "Email" took `email` and
    // the Email input added after it became `email2`.
    const holdsValue = isInputType(descriptor) || typeof descriptor?.sectionFields === 'function';
    let named = field;
    if (holdsValue && field.name === undefined) {
      const label = (field.props?.label as string) ?? '';
      const scope = { ...schema, fields: [...schema.fields, ...taken] };
      named = { ...field, name: uniqueName(scope, slugifyName(label) || field.id) };
    }
    // Names already in the subtree count as taken for the fields after them.
    if (named.name !== undefined) taken.push(named);
    return field.children?.length ? { ...named, children: field.children.map(assign) } : named;
  };
  return assign(node);
}
