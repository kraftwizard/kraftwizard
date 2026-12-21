/**
 * The form trigger's output, typed from the form itself: a
 * KraftWizard form schema's fields as the JSON Schema of a submission, so
 * the editor's variable picker, autocomplete and test input list the form's
 * own fields with their types. Structural, so this package needn't depend
 * on the forms packages: any `{ fields }` tree with `type`, `name` (or
 * `id`), `props` and `children` will do.
 */
import type { JsonSchema } from '@kraftwizard/workflow-core';

/** One field of a form schema, as much of it as the output needs. */
export interface FormFieldLike {
  id?: string;
  name?: string;
  type: string;
  label?: string;
  props?: { label?: unknown; options?: unknown; multiple?: unknown; [key: string]: unknown };
  validation?: Array<{ type?: unknown }>;
  children?: FormFieldLike[];
}

/** A form schema, or just its fields. */
export type FormSchemaLike = { fields: FormFieldLike[] } | FormFieldLike[];

/** Fields that show something but hold no value. */
const DISPLAY = new Set(['button', 'reset', 'divider', 'label', 'heading', 'spacer', 'alert', 'image', 'staticText', 'html', 'link', 'progress', 'progressCircle', 'tooltip', 'breadcrumb', 'menu', 'placeholder', 'headerCell', 'qrcode', 'embeddedForm']);
const NUMBER = new Set(['number', 'numberFormat', 'rating', 'slider']);
const BOOLEAN = new Set(['checkbox', 'switch']);
const LIST = new Set(['checkboxGroup', 'multiselect', 'tags']);
const FORMAT: Record<string, string> = { email: 'email', url: 'uri', date: 'date', datetime: 'date-time', time: 'time', color: 'color' };

/** The values a field's static options allow, when it has some. */
function optionValues(options: unknown): unknown[] | undefined {
  if (!Array.isArray(options) || !options.length) return undefined;
  const values = options.map((o) => (o && typeof o === 'object' && 'value' in o ? (o as { value: unknown }).value : o)).filter((v) => typeof v === 'string' || typeof v === 'number');
  return values.length === options.length ? values : undefined;
}

function fieldSchema(f: FormFieldLike, props: Record<string, JsonSchema>, required: string[]): void {
  const label = typeof f.label === 'string' ? f.label : typeof f.props?.label === 'string' ? f.props.label : undefined;
  const key = f.name ?? f.id;
  if (f.type === 'repeater' || f.type === 'table') {
    if (!key) return;
    const item = objectOf(f.children ?? []);
    props[key] = { type: 'array', items: item, ...(label ? { description: label } : {}) };
  } else if (DISPLAY.has(f.type)) {
    return;
  } else if (f.children?.length && f.type !== 'matrix') {
    // A layout container: its fields are the form's own.
    for (const c of f.children) fieldSchema(c, props, required);
    return;
  } else {
    if (!key) return;
    const values = optionValues(f.props?.options);
    let s: JsonSchema;
    if (NUMBER.has(f.type)) s = { type: 'number' };
    else if (BOOLEAN.has(f.type)) s = { type: 'boolean' };
    else if (LIST.has(f.type)) s = { type: 'array', items: { type: 'string', ...(values ? { enum: values } : {}) } };
    else if (f.type === 'file') s = { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, size: { type: 'number' }, type: { type: 'string' } }, additionalProperties: true } };
    else if (f.type === 'dateRange') s = { type: 'object', properties: { start: { type: 'string', format: 'date' }, end: { type: 'string', format: 'date' } } };
    else if (f.type === 'range') s = { type: 'array', items: { type: 'number' } };
    else if (f.type === 'matrix') s = { type: 'object', additionalProperties: true };
    else if (f.type === 'select' && f.props?.multiple === true) s = { type: 'array', items: { type: 'string', ...(values ? { enum: values } : {}) } };
    else s = { type: 'string', ...(FORMAT[f.type] ? { format: FORMAT[f.type] } : {}), ...(values && ['select', 'radio', 'autocomplete'].includes(f.type) ? { enum: values } : {}) };
    props[key] = { ...s, ...(label ? { description: label } : {}) };
  }
  if (f.validation?.some((r) => r?.type === 'required')) required.push(key);
}

function objectOf(fields: FormFieldLike[]): JsonSchema {
  const properties: Record<string, JsonSchema> = {};
  const required: string[] = [];
  for (const f of fields) if (f && typeof f.type === 'string') fieldSchema(f, properties, required);
  return { type: 'object', properties, ...(required.length ? { required: [...new Set(required)] } : {}) };
}

/**
 * The JSON Schema of a form's submission: one property per field
 * that holds a value, keyed by its `name` (or `id`), typed from its field
 * type — text as strings (with `format` for email, URL, date and time, and
 * `enum` for static options), numbers, ratings and sliders as numbers,
 * checkboxes and switches as booleans, multi-selects and checkbox groups as
 * lists, file uploads as lists of files, and repeaters as lists of their
 * own fields. Layout containers are looked through; headings, buttons and
 * other display fields are left out. A field with a `required` rule is
 * required.
 */
export function formOutputSchema(form: FormSchemaLike): JsonSchema {
  const schema = objectOf(Array.isArray(form) ? form : (form?.fields ?? []));
  return { ...schema, description: 'The submission’s answers, by field name.', additionalProperties: true };
}
