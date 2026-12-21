import type { FieldDefinition } from '@kraftwizard/forms-core';
import { componentRegistry } from '@kraftwizard/forms-core';

/**
 * How a field's default value is authored and stored.
 *
 * The designer used to offer a plain text box for every type, so a checkbox
 * default typed as "false" was saved as the *string* "false" — which is
 * truthy, rendered the box ticked and let a required consent box submit
 * untouched — and a number default of 5 reached the backend as "5", where a
 * computed `subtotal + tax` concatenated it instead of adding.
 *
 * Every type now maps to the editor that produces its real value type, and
 * `normalizeDefaultValue` repairs schemas saved before this existed.
 */
export type DefaultValueKind =
  | 'boolean'
  | 'number'
  | 'option' // one value from `props.options`
  | 'options' // several values from `props.options`
  | 'list' // free-form string list
  | 'date'
  | 'time'
  | 'datetime'
  | 'color'
  | 'text';

const KIND_BY_TYPE: Record<string, DefaultValueKind | null> = {
  checkbox: 'boolean',
  switch: 'boolean',
  number: 'number',
  numberFormat: 'number',
  slider: 'number',
  rating: 'number',
  select: 'option',
  radio: 'option',
  autocomplete: 'option',
  checkboxGroup: 'options',
  multiselect: 'options',
  tags: 'list',
  date: 'date',
  time: 'time',
  datetime: 'datetime',
  color: 'color',
  // Values with no sensible single default to type in: a secret, binary
  // uploads, drawn ink, structured grids and paired bounds.
  password: null,
  file: null,
  signature: null,
  table: null,
  matrix: null,
  repeater: null,
  range: null,
  dateRange: null,
  // Progress is display, driven by its own `props.value` editor; a second
  // "default value" box beside it would be two controls for one number.
  progress: null,
  progressCircle: null,
};

/**
 * The editor a field type's default value needs, or `null` when it has none.
 *
 * Aliases (`dropdown`, `toggle`, `datePicker`, …) resolve through the registry
 * to their canonical type, and anything the registry marks as holding no value
 * gets no editor — so a newly registered static type never grows a "Value"
 * box, and a newly registered input falls back to text.
 */
export function defaultValueKind(type: string): DefaultValueKind | null {
  const descriptor = componentRegistry.get(type);
  if (descriptor?.isInput === false) return null;
  const canonical = descriptor?.type ?? type;
  if (canonical in KIND_BY_TYPE) return KIND_BY_TYPE[canonical];
  return descriptor ? 'text' : null;
}

/**
 * Coerce a stored default into the type its field expects.
 *
 * Returns `undefined` for "no default", which callers should store as an
 * absent key rather than an empty string so the registry default applies.
 */
export function normalizeDefaultValue(type: string, value: unknown): unknown {
  if (value === undefined || value === null) return undefined;
  const kind = defaultValueKind(type);

  switch (kind) {
    case 'boolean':
      if (typeof value === 'boolean') return value || undefined;
      // Only an explicit "true" means on; "false", "" and junk mean no default.
      return String(value).trim().toLowerCase() === 'true' ? true : undefined;

    case 'number': {
      if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
      const text = String(value).trim();
      if (text === '') return undefined;
      const parsed = Number(text);
      return Number.isFinite(parsed) ? parsed : undefined;
    }

    case 'options':
    case 'list': {
      if (Array.isArray(value)) return value.length ? value : undefined;
      const items = String(value)
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      return items.length ? items : undefined;
    }

    default:
      return value === '' ? undefined : value;
  }
}

/**
 * Repair every default value in a field tree. Pure: untouched fields are
 * returned by reference so history and memoisation are not disturbed.
 */
export function migrateDefaultValues(fields: FieldDefinition[]): FieldDefinition[] {
  const migrated = fields.map((field) => {
    const children = field.children?.length ? migrateDefaultValues(field.children) : field.children;

    const hasDefault = 'defaultValue' in field;
    const normalized = hasDefault ? normalizeDefaultValue(field.type, field.defaultValue) : undefined;
    const changed = hasDefault && !Object.is(normalized, field.defaultValue);

    if (!changed && children === field.children) return field;

    const next: FieldDefinition = { ...field, children };
    if (changed) {
      if (normalized === undefined) delete next.defaultValue;
      else next.defaultValue = normalized;
    }
    return next;
  });
  // Keep the original array when nothing in it changed, so a parent whose
  // subtree needed no repair is itself returned untouched.
  return migrated.every((field, i) => field === fields[i]) ? fields : migrated;
}
