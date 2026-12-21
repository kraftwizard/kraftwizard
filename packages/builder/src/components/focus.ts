import { flushSync } from 'react-dom';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import type { BuilderStore } from '../store';
import { findPath, getAtPath } from '../store/paths';

/**
 * Where focus goes once `fieldId` is removed: the field after it, else the
 * one before it, else its container. `null` when it was the only field.
 */
export function neighbourOf(fields: FieldDefinition[], fieldId: string): string | null {
  const path = findPath(fields, fieldId);
  if (!path) return null;
  const parent = path.length > 1 ? getAtPath(fields, path.slice(0, -1)) : null;
  const siblings = parent ? (parent.children ?? []) : fields;
  const index = path[path.length - 1];
  return siblings[index + 1]?.id ?? siblings[index - 1]?.id ?? parent?.id ?? null;
}

/**
 * The element in `root` whose `attribute` is `id`. Compared in script rather
 * than built into a selector, so an imported field id with quotes or
 * brackets in it cannot break the query.
 */
export function elementFor(root: ParentNode | null | undefined, attribute: string, id: string): HTMLElement | null {
  if (!root) return null;
  for (const el of Array.from(root.querySelectorAll<HTMLElement>(`[${attribute}]`))) {
    if (el.getAttribute(attribute) === id) return el;
  }
  return null;
}

/**
 * The attribute that ties an element to its field: `data-field-id` on canvas
 * cards, `data-tree-id` on rows of the structure tree.
 */
export type FieldAttribute = 'data-field-id' | 'data-tree-id';

/**
 * Focus the element for `fieldId` inside `area` — or, when it is not there,
 * `area` itself, so focus never falls to the page.
 */
export function focusField(area: HTMLElement | null | undefined, attribute: FieldAttribute, fieldId: string | null) {
  if (!area) return;
  ((fieldId && elementFor(area, attribute, fieldId)) || area).focus();
}

/**
 * Apply a change to the form now, so focus can be placed on what it renders.
 *
 * The canvas remounts its fields whenever the set or order of fields changes,
 * so the element that had focus — a card, its Delete button — is gone
 * afterwards and focus fell to the page. Rendering synchronously lets the
 * caller put focus on the field's new element straight away.
 */
export function applyNow(change: () => void) {
  flushSync(change);
}

/** Delete a field and move focus to its neighbour within `area`. */
export function removeKeepingFocus(
  store: BuilderStore,
  fieldId: string,
  area: HTMLElement | null | undefined,
  attribute: FieldAttribute
) {
  const { schema, removeField } = store.getState();
  const next = neighbourOf(schema.fields, fieldId);
  applyNow(() => removeField(fieldId));
  focusField(area, attribute, next);
}
