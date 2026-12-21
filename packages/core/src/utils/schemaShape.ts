import type { FieldDefinition, FormSchema } from '../types/schema';

/**
 * Structural checks for schema JSON that arrives at run time.
 *
 * A schema fetched for an embedded form can be anything a URL returns: an API
 * envelope (`{ data: { fields } }`), an error body, or a bare `{ id }`. The
 * renderer used to take a missing `fields` as "no override" and draw the
 * *host* form's fields instead — which contain the embed itself, so it
 * recursed until the tab froze. These say whether a value can be rendered at
 * all; they do not judge whether its rules make sense.
 */

/** Deeper nesting than any real form, and shallow enough to never overflow the stack. */
const MAX_TREE_DEPTH = 64;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isFieldTree(value: unknown, depth: number): value is FieldDefinition[] {
  if (!Array.isArray(value) || depth > MAX_TREE_DEPTH) return false;
  return value.every(
    (field) =>
      isPlainObject(field) &&
      typeof field.id === 'string' &&
      typeof field.type === 'string' &&
      (field.name === undefined || typeof field.name === 'string') &&
      (field.props === undefined || isPlainObject(field.props)) &&
      (field.children === undefined || isFieldTree(field.children, depth + 1))
  );
}

/** Whether `value` is a list of field definitions, children included. */
export function isFieldList(value: unknown): value is FieldDefinition[] {
  return isFieldTree(value, 0);
}

/** Whether `value` has the shape of a form schema: an object with a field list. */
export function isFormSchema(value: unknown): value is FormSchema {
  return isPlainObject(value) && isFieldList(value.fields);
}
