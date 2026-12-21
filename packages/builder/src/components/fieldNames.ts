import type { FieldDefinition } from '@kraftwizard/forms-core';
import { componentRegistry } from '@kraftwizard/forms-core';
import { findPath, getAtPath } from '../store/paths';
import type { Translate } from '../i18n';

/**
 * A field type's display name: `type.<type>` from the designer's strings
 * when given, else its descriptor's label, else the type.
 */
export const typeLabel = (type: string, t?: Translate): string => {
  const label = componentRegistry.get(type)?.label ?? type;
  return t ? t(`type.${type}`, null, label) : label;
};

/**
 * What to call a field to a person: its label, else a name the author chose,
 * else its type's display name. A field with no label used to show its
 * generated id (`field-1790339825058-…`), which is how an unlabelled
 * Container or Columns appeared in the tree — and how drag announcements
 * read every field.
 */
export function fieldDisplayName(field: FieldDefinition, t?: Translate): string {
  const label = field.props?.label;
  if (typeof label === 'string' && label.trim()) return label;
  const isGeneratedName = !field.name || field.name === field.id || /^field-\d/.test(field.name);
  return isGeneratedName ? typeLabel(field.type, t) : field.name!;
}

/** The field with `fieldId`, at any depth. */
export function findField(fields: FieldDefinition[], fieldId: string): FieldDefinition | null {
  const path = findPath(fields, fieldId);
  return path ? getAtPath(fields, path) : null;
}
