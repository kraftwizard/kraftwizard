import type { FieldDefinition, FormSchema } from '../types/schema';
import { builtInTypeFactsOf } from '../registry/serverTypes';
import { getFieldKey, walkValueFields } from './fieldKey';
import { sameOptionValue } from './options';
import { hasOwn, isRecord, writeOwn, type Values } from './valuePath';

/** A file entry: `FormData` holds a `Blob` appended to it as a `File`. Where there is `FormData`, there is `Blob`. */
const isFile = (value: unknown): value is File => value instanceof Blob;

/** JSON text as its value, or the text itself when it is not JSON. */
const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

/** A field's option values, as its `options` prop lists them. */
const optionValues = (field: FieldDefinition): unknown[] =>
  (Array.isArray(field.props?.options) ? field.props.options : []).map((option: unknown) =>
    isRecord(option) ? option.value : option
  );

/** A choice as the option's own value: `"2"` is `2` where the option is `2`. */
const asOption = (field: FieldDefinition, text: unknown) =>
  optionValues(field).find((option) => sameOptionValue(option, text)) ?? text;

/** A field's text entries as its type's value; text that is not one stays text. */
function fromText(field: FieldDefinition, texts: string[]): unknown {
  const text = texts[0] ?? '';
  switch (builtInTypeFactsOf(field.type)?.kind) {
    case 'string':
      return text;
    case 'number': {
      const n = Number(text);
      return text.trim() !== '' && Number.isFinite(n) ? n : text;
    }
    case 'boolean':
      return text === 'true' ? true : text === 'false' ? false : text;
    case 'choice':
      return asOption(field, text);
    case 'choices': {
      // One JSON entry from `toFormData`, or one entry per item from an HTML form.
      const list = texts.length === 1 ? parsed(text) : texts;
      return Array.isArray(list) ? list.map((item) => asOption(field, item)) : [asOption(field, list)];
    }
    default:
      return parsed(text);
  }
}

/**
 * Submitted `FormData` as the values the form held (F-14): the inverse of
 * `toFormData` from `@kraftwizard/forms-components`, for a server to pass to
 * `validateValues`. `FormData` holds only text and files, so a number came
 * back as `"3"`, a tick box as `"true"`, a list as JSON text, and each was
 * refused or misread. Each field's entry is read as its type's value:
 *
 * - a number or a boolean from its text, a choice as its option's value, a
 *   list, a record or a repeater's items from JSON (a list may also be sent
 *   as one entry per item, as an HTML form sends it);
 * - a file field's files as `{ name, size, type, file }`, in a repeater's
 *   items too (`lines.0.doc`);
 * - a type core does not know, from JSON where its text is JSON.
 *
 * Text that is not the value its type takes is kept as text, for
 * `validateValues` to refuse. Entries no field holds are left out.
 */
export function fromFormData(schema: Pick<FormSchema, 'fields'>, data: FormData): Record<string, unknown> {
  const values: Values = {};
  const fields = Array.isArray(schema.fields) ? schema.fields : [];
  // A table's and a repeater's columns are inside their items.
  const owns = { get: (type: string) => ({ ownsChildValues: builtInTypeFactsOf(type)?.kind === 'records' }) };
  walkValueFields(fields, owns, (field) => {
    const key = getFieldKey(field);
    const entries = data.getAll(key);
    if (!entries.length) return;
    const files = entries.filter(isFile);
    if (files.length === entries.length) {
      writeOwn(values, key, files.map((file) => ({ name: file.name, size: file.size, type: file.type, file })));
      return;
    }
    writeOwn(values, key, fromText(field, entries.filter((entry): entry is string => typeof entry === 'string')));
  });

  // Files inside a repeater's items, under their item paths
  // (`lines.0.doc`), back beside their details.
  for (const name of new Set(data.keys())) {
    const [key, index, column, ...deeper] = name.split('.');
    const rows = hasOwn(values, key) ? values[key] : undefined;
    const row = Array.isArray(rows) && column !== undefined && !deeper.length ? rows[Number(index)] : undefined;
    const details = isRecord(row) && hasOwn(row, column) ? row[column] : undefined;
    if (!Array.isArray(details)) continue;
    const files = data.getAll(name).filter(isFile);
    writeOwn(row as Values, column, details.map((info, i) => (isRecord(info) && files[i] ? { ...info, file: files[i] } : info)));
  }
  return values;
}
