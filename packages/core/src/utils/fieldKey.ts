import type { FieldDefinition, FormSchema } from '../types/schema';

/**
 * The key a field's value is stored and submitted under.
 *
 * `id` is generated (`text-1738169400123`) and exists for selection and
 * drag-and-drop. Keying submissions by it produces payloads no backend can
 * consume, so `name` wins when present. The builder derives `name` from the
 * field label.
 */
export function getFieldKey(field: Pick<FieldDefinition, 'id' | 'name'>): string {
  return field.name ?? field.id;
}

/** Depth-first walk over a field tree, including layout containers. */
export function walkFields(
  fields: FieldDefinition[],
  visit: (field: FieldDefinition, path: number[]) => void,
  parentPath: number[] = []
): void {
  fields.forEach((field, index) => {
    const path = [...parentPath, index];
    visit(field, path);
    if (field.children?.length) walkFields(field.children, visit, path);
  });
}

/** The slice of a registry `walkValueFields` needs. */
export interface ValueFieldLookup {
  get(type: string): { ownsChildValues?: boolean } | undefined;
}

/**
 * Walk the fields that are form values, not merely every node in the tree.
 *
 * Identical to `walkFields` except that it does not descend into a container
 * whose descriptor declares `ownsChildValues` (a repeater's children are its
 * item template, not form fields). Use it anywhere the question is "which
 * keys does this form hold" — seeding values, validation, step gating.
 *
 * `ancestors` is the chain of containers around `field`, outermost first. A
 * field is on screen only while every one of them is, so anything deciding
 * visibility needs it.
 */
export function walkValueFields(
  fields: FieldDefinition[],
  registry: ValueFieldLookup,
  visit: (field: FieldDefinition, ancestors: readonly FieldDefinition[]) => void
): void {
  const walk = (list: FieldDefinition[], ancestors: readonly FieldDefinition[]) => {
    for (const field of list) {
      visit(field, ancestors);
      if (field.children?.length && !registry.get(field.type)?.ownsChildValues) {
        walk(field.children, [...ancestors, field]);
      }
    }
  };
  walk(fields, []);
}

/**
 * The key a field inside one item of an `ownsChildValues` container (a
 * repeater) is validated, touched and reported under: `lines.0.sku` for the
 * `sku` field of the first item of `lines`.
 *
 * The same dotted form most form libraries use, so an `onError` payload maps
 * straight onto a server's field errors.
 */
export function itemFieldPath(containerKey: string, index: number, fieldKey: string): string {
  return `${containerKey}.${index}.${fieldKey}`;
}

/** Find a field anywhere in the tree by id. */
export function findFieldById(
  fields: FieldDefinition[],
  id: string
): FieldDefinition | undefined {
  let found: FieldDefinition | undefined;
  walkFields(fields, (field) => {
    if (!found && field.id === id) found = field;
  });
  return found;
}

/** Index path to a field, or `undefined` if it is not in the tree. */
export function findFieldPath(
  fields: FieldDefinition[],
  id: string
): number[] | undefined {
  let found: number[] | undefined;
  walkFields(fields, (field, path) => {
    if (!found && field.id === id) found = path;
  });
  return found;
}

/**
 * Maps every way a schema can refer to a field — by `id` or by `name` — onto
 * its value key.
 *
 * Conditional rules and computed expressions are authored against whichever
 * the author had to hand, so both must resolve. Names take precedence on
 * collision, since a name is explicit and an id is generated.
 */
export function buildRefToKeyMap(schema: Pick<FormSchema, 'fields'>): Map<string, string> {
  const refToKey = new Map<string, string>();
  walkFields(schema.fields, (field) => {
    const key = getFieldKey(field);
    // Seed the id first so an explicit name overwrites it.
    if (!refToKey.has(field.id)) refToKey.set(field.id, key);
    refToKey.set(key, key);
  });
  return refToKey;
}

/**
 * Each field's `id` by the references a schema may use for it — its `id`
 * and its key — so an action naming a field by `name` finds its element.
 */
export function buildRefToIdMap(schema: { fields: FieldDefinition[] }): Map<string, string> {
  const map = new Map<string, string>();
  walkFields(schema.fields, (field) => {
    if (!map.has(field.id)) map.set(field.id, field.id);
    const key = getFieldKey(field);
    if (!map.has(key)) map.set(key, field.id);
  });
  return map;
}
