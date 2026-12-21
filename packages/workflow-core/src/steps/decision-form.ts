/**
 * Approval decision forms: what an approver fills in alongside the
 * decision, such as an adjusted amount or a reason. The form is a
 * `@kraftwizard/forms-core` form schema, so a host's inbox draws it with the MIT form
 * renderer; the runtime checks the submitted values against it here, with
 * no dependency on the renderer. A host can swap in a fuller check with the
 * runtime's `checkDecision` option.
 */

/** The field types a decision form may use. */
export const DECISION_FIELD_TYPES = ['text', 'textarea', 'email', 'number', 'select', 'radio', 'checkbox', 'date'] as const;
/** A field type a decision form may use. */
export type DecisionFieldType = (typeof DECISION_FIELD_TYPES)[number];

/** One question on a decision form, in the forms package's field shape. */
export interface DecisionField {
  id?: string;
  name: string;
  type: DecisionFieldType;
  props?: {
    label?: string;
    required?: boolean;
    options?: Array<string | { label: string; value: string }>;
    min?: number;
    max?: number;
    maxLength?: number;
    helperText?: string;
  };
}

/** A decision form: a form schema with the fields the approver fills in. */
export interface DecisionForm {
  id?: string;
  version?: string;
  fields: DecisionField[];
}

/** An answer that doesn't fit its field. */
export interface DecisionIssue {
  field: string;
  message: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const FIELD_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const optionValues = (f: DecisionField) => (f.props?.options ?? []).map((o) => (typeof o === 'string' ? o : o.value));

/** Why a decision form isn't usable, or [] (for validate()). */
export function decisionFormProblems(form: unknown): string[] {
  if (!isObject(form) || !Array.isArray(form.fields)) return ['The decision form needs a list of fields'];
  if (!form.fields.length) return ['The decision form has no fields'];
  if (form.fields.length > 30) return ['A decision form has at most 30 fields'];
  const problems: string[] = [];
  const names = new Set<string>();
  form.fields.forEach((f, i) => {
    if (!isObject(f) || typeof f.name !== 'string' || !FIELD_NAME.test(f.name)) return void problems.push(`Field ${i + 1} needs a name made of letters, digits and _`);
    if (names.has(f.name)) problems.push(`Two fields are named “${f.name}”`);
    names.add(f.name);
    if (!(DECISION_FIELD_TYPES as readonly string[]).includes(f.type as string)) problems.push(`“${f.name}” is a ${String(f.type)} field; a decision form can use ${DECISION_FIELD_TYPES.join(', ')}`);
    if ((f.type === 'select' || f.type === 'radio') && !optionValues(f as unknown as DecisionField).length) problems.push(`“${f.name}” needs options to choose from`);
  });
  return problems;
}

/**
 * Checks submitted values against a decision form: required fields, types,
 * options and limits. Returns the values to keep — declared fields only,
 * numbers as numbers — and any issues.
 */
export function checkDecisionValues(form: DecisionForm, input: unknown): { values: Record<string, unknown>; issues: DecisionIssue[] } {
  const raw = isObject(input) ? input : {};
  const values: Record<string, unknown> = {};
  const issues: DecisionIssue[] = [];
  for (const f of form.fields) {
    const label = f.props?.label || f.name;
    let v = Object.prototype.hasOwnProperty.call(raw, f.name) ? raw[f.name] : undefined;
    const empty = v === undefined || v === null || v === '' || (f.type === 'checkbox' && v === false);
    if (empty) {
      if (f.props?.required) issues.push({ field: f.name, message: `${label} is required` });
      if (f.type === 'checkbox') values[f.name] = false;
      continue;
    }
    switch (f.type) {
      case 'number': {
        const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
        if (!Number.isFinite(n)) issues.push({ field: f.name, message: `${label} must be a number` });
        else if (f.props?.min !== undefined && n < f.props.min) issues.push({ field: f.name, message: `${label} must be at least ${f.props.min}` });
        else if (f.props?.max !== undefined && n > f.props.max) issues.push({ field: f.name, message: `${label} must be at most ${f.props.max}` });
        else values[f.name] = n;
        continue;
      }
      case 'checkbox':
        if (typeof v !== 'boolean') issues.push({ field: f.name, message: `${label} must be yes or no` });
        else values[f.name] = v;
        continue;
      case 'select':
      case 'radio':
        if (typeof v !== 'string' || !optionValues(f).includes(v)) issues.push({ field: f.name, message: `${label} must be one of the options` });
        else values[f.name] = v;
        continue;
      case 'date':
        if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) issues.push({ field: f.name, message: `${label} must be a date (YYYY-MM-DD)` });
        else values[f.name] = v;
        continue;
      default: {
        if (typeof v === 'number') v = String(v);
        if (typeof v !== 'string') {
          issues.push({ field: f.name, message: `${label} must be text` });
          continue;
        }
        const max = f.props?.maxLength ?? (f.type === 'textarea' ? 5000 : 500);
        if (v.length > max) issues.push({ field: f.name, message: `${label} is longer than ${max} characters` });
        else if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) issues.push({ field: f.name, message: `${label} must be an email address` });
        else values[f.name] = v;
      }
    }
  }
  return { values, issues };
}

/** Values that pass the form, for test runs that choose an outcome. */
export function sampleDecisionValues(form: DecisionForm): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of form.fields) {
    const opts = optionValues(f);
    out[f.name] =
      f.type === 'number' ? (f.props?.min ?? 0) : f.type === 'checkbox' ? true : f.type === 'date' ? '2026-01-01' : f.type === 'email' ? 'approver@example.com' : opts.length ? opts[0] : 'Sample answer';
  }
  return out;
}
