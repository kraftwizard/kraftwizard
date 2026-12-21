import type { FieldDefinition, FormSchema } from '@kraftwizard/forms-core';
import type { Translate } from '../i18n/translate';

/**
 * Path-based field operations.
 *
 * The store previously mutated `schema.fields` directly, so `duplicateField`,
 * `moveField`, `setFieldLayout` and every validation/conditional action
 * silently did nothing for a field nested inside a container — the field was
 * simply not in the array they searched. Addressing fields by index path fixes
 * that once, for every action.
 */

/** Index path from the schema root, e.g. `[2, 0]` for the first child of field 3. */
export type FieldPath = number[];

/** Locate a field by id, returning its index path. */
export function findPath(fields: FieldDefinition[], fieldId: string): FieldPath | null {
  for (let i = 0; i < fields.length; i++) {
    if (fields[i].id === fieldId) return [i];
    const children = fields[i].children;
    if (children?.length) {
      const nested = findPath(children, fieldId);
      if (nested) return [i, ...nested];
    }
  }
  return null;
}

/** Read the field at a path. */
export function getAtPath(fields: FieldDefinition[], path: FieldPath): FieldDefinition | null {
  let current: FieldDefinition | undefined = fields[path[0]];
  for (let depth = 1; depth < path.length; depth++) {
    if (!current?.children) return null;
    current = current.children[path[depth]];
  }
  return current ?? null;
}

/** Replace the field at a path, returning a new tree. */
export function updateAtPath(
  fields: FieldDefinition[],
  path: FieldPath,
  update: (field: FieldDefinition) => FieldDefinition
): FieldDefinition[] {
  const [index, ...rest] = path;
  return fields.map((field, i) => {
    if (i !== index) return field;
    if (rest.length === 0) return update(field);
    return { ...field, children: updateAtPath(field.children ?? [], rest, update) };
  });
}

/** Remove the field at a path, returning a new tree. */
export function removeAtPath(fields: FieldDefinition[], path: FieldPath): FieldDefinition[] {
  const [index, ...rest] = path;
  if (rest.length === 0) return fields.filter((_, i) => i !== index);
  return fields.map((field, i) =>
    i === index ? { ...field, children: removeAtPath(field.children ?? [], rest) } : field
  );
}

/**
 * Insert a field at a path. The final path segment is the position within its
 * parent's list; everything before it addresses the parent.
 */
export function insertAtPath(
  fields: FieldDefinition[],
  path: FieldPath,
  field: FieldDefinition
): FieldDefinition[] {
  if (path.length === 1) {
    const next = [...fields];
    next.splice(Math.max(0, Math.min(path[0], next.length)), 0, field);
    return next;
  }

  const [index, ...rest] = path;
  return fields.map((existing, i) =>
    i === index
      ? { ...existing, children: insertAtPath(existing.children ?? [], rest, field) }
      : existing
  );
}

/** Append a field to a container's children, addressed by container id. */
export function appendToContainer(
  fields: FieldDefinition[],
  containerId: string,
  field: FieldDefinition,
  position?: number
): FieldDefinition[] {
  return fields.map((existing) => {
    if (existing.id === containerId) {
      const children = [...(existing.children ?? [])];
      children.splice(position ?? children.length, 0, field);
      return { ...existing, children };
    }
    if (existing.children?.length) {
      return {
        ...existing,
        children: appendToContainer(existing.children, containerId, field, position),
      };
    }
    return existing;
  });
}

/** Every field in the tree, depth first. */
/**
 * Lift legacy action config onto the canonical `field.actions` key.
 *
 * The Actions editor used to write `props.onChangeActions` / `onBlurActions` /
 * `onFocusActions`, which the renderer never read. Schemas saved before that
 * fix would otherwise lose their actions silently, so they are migrated on
 * import and on draft load.
 */
export function migrateLegacyActions(fields: FieldDefinition[]): FieldDefinition[] {
  const EVENTS = ['onChange', 'onBlur', 'onFocus'] as const;

  return fields.map((field) => {
    const props = { ...(field.props ?? {}) } as Record<string, unknown>;
    let actions = field.actions;
    let touched = false;

    for (const event of EVENTS) {
      const legacy = props[`${event}Actions`];
      if (legacy !== undefined) delete props[`${event}Actions`];
      if (!Array.isArray(legacy) || legacy.length === 0) continue;

      touched = true;
      actions = {
        ...actions,
        [event]: legacy.map((entry) => {
          const item = entry as { handler?: string; data?: Record<string, unknown> };
          // The legacy shape stored the handler name under `handler` and the
          // event under `type`; the schema stores the handler under `type`.
          return { type: item.handler ?? 'log', params: item.data ?? {} };
        }),
      };
    }

    const children = field.children?.length
      ? migrateLegacyActions(field.children)
      : field.children;

    if (!touched && children === field.children) return field;
    return { ...field, props, actions, children };
  });
}

export function flattenFields(fields: FieldDefinition[]): FieldDefinition[] {
  return fields.flatMap((field) => [field, ...flattenFields(field.children ?? [])]);
}

/**
 * Turn a label into a data key: `Email Address` -> `emailAddress`.
 *
 * Submitted payloads are keyed by `name`, so every field needs one. Falling
 * back to the generated id produces `{"field-1738169400123": "..."}`, which no
 * backend can consume.
 */
export function slugifyName(label: string): string {
  const cleaned = label
    .trim()
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .split(/[\s_-]+/)
    .filter(Boolean);

  if (cleaned.length === 0) return '';

  return cleaned
    .map((word, i) =>
      i === 0
        ? word.charAt(0).toLowerCase() + word.slice(1)
        : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join('');
}

/** A name not already used elsewhere in the schema. */
/**
 * Why `name` cannot be a field's data key, or `null` when it can.
 *
 * Names are checked rather than rewritten: every keystroke used to go through
 * `uniqueName(slugifyName(…))`, so `user_id` became `userId`, typing
 * `emailConfirm` beside an `email` gave `email2Confirm`, and no designer could
 * match an existing backend's keys. A `.` is refused because the form reads
 * one as a path into a section or a repeater item.
 */
export function nameProblem(schema: FormSchema, fieldId: string, name: string, t?: Translate): string | null {
  // In the designer's language when it passes its strings; English otherwise.
  const say = (key: 'name.required' | 'name.chars' | 'name.reserved' | 'name.taken', english: string) =>
    t ? t(key, { name }) : english;
  if (!name) return say('name.required', 'A name is required: the field submits its value under it.');
  if (!/^[A-Za-z0-9_-]+$/.test(name)) return say('name.chars', 'Use letters, digits, _ and - only.');
  if (name === '__proto__' || name in Object.prototype) return say('name.reserved', `"${name}" is reserved.`);
  if (flattenFields(schema.fields).some((field) => field.id !== fieldId && field.name === name)) {
    return say('name.taken', `Another field already submits under "${name}".`);
  }
  return null;
}

export function uniqueName(schema: FormSchema, desired: string, excludeId?: string): string {
  const taken = new Set(
    flattenFields(schema.fields)
      .filter((field) => field.id !== excludeId && field.name)
      .map((field) => field.name as string)
  );

  if (!desired) return desired;
  if (!taken.has(desired)) return desired;

  let suffix = 2;
  while (taken.has(`${desired}${suffix}`)) suffix++;
  return `${desired}${suffix}`;
}

/** Deep-clone a field subtree with fresh ids and names. */
export function cloneFieldTree(
  field: FieldDefinition,
  makeId: () => string,
  schema: FormSchema
): FieldDefinition {
  const clone: FieldDefinition = {
    ...field,
    id: makeId(),
    children: field.children?.map((child) => cloneFieldTree(child, makeId, schema)),
  };

  if (field.name) {
    clone.name = uniqueName(schema, field.name);
  }

  return clone;
}
