import type { ConditionalWhen, FieldDefinition, FormSchema } from '../types/schema';
import { getFieldKey } from './fieldKey';
import { migrateSchema } from './migrateSchema';
import { hasOwn, isRecord, writeOwn, type Values } from './valuePath';

/**
 * The sensitive-field rule, in one place (SAFE-18, FORM-31): the renderer
 * applies it to unfinished responses (`onPartial`), and a server applies it
 * again to what it receives (`stripSensitiveValues` from
 * `@kraftwizard/forms-core/server`). A field is sensitive when it is marked
 * `sensitive: true`, when its type is (a password, a signature), or when it
 * sits inside a container or an embedded form marked so — in a repeater's
 * rows too.
 */

/** What the rule needs to know of a field type. */
export interface ValueTypeShape {
  /** Every field of the type holds personal or secret data. */
  sensitive?: boolean;
  /** Its children are the template of each item of its value (a repeater's rows). */
  ownsChildValues?: boolean;
  /** The fields of the section its value holds (an embedded form's), when they are inline. */
  sectionFields?: (field: FieldDefinition) => FieldDefinition[] | undefined;
}

/** Field types by name: a registry, or any `{ get(type) }`. */
export interface ValueTypeLookup {
  get(type: string): ValueTypeShape | undefined;
}

/**
 * What the built-in field types mean for values, without their components,
 * so a server knows them too. `@kraftwizard/forms-components` registers its types
 * with these very facts.
 */
export const builtInValueTypes: Readonly<Record<string, ValueTypeShape>> = Object.freeze({
  password: { sensitive: true },
  signature: { sensitive: true },
  repeater: { ownsChildValues: true },
  embeddedForm: {
    sectionFields: (field: FieldDefinition) => {
      const inline = field.props?.formSchema as FormSchema | undefined;
      return inline && Array.isArray(inline.fields) ? migrateSchema(inline).fields : undefined;
    },
  },
});

/** A type's shape: the built-in facts, with a registered descriptor's over them. */
export function valueTypeOf(type: string, types?: ValueTypeLookup): ValueTypeShape {
  const builtIn = hasOwn(builtInValueTypes, type) ? builtInValueTypes[type] : undefined;
  const given = types?.get(type);
  return {
    sensitive: given?.sensitive ?? builtIn?.sensitive,
    ownsChildValues: given?.ownsChildValues ?? builtIn?.ownsChildValues,
    sectionFields: given?.sectionFields ?? builtIn?.sectionFields,
  };
}

/** Whether a field is marked sensitive, or of a sensitive type. Not its containers: see `stripSensitiveValues`. */
export function isSensitiveField(field: FieldDefinition, types?: ValueTypeLookup): boolean {
  return field.sensitive === true || valueTypeOf(field.type, types).sensitive === true;
}

export interface StripSensitiveOptions {
  /**
   * Field types beyond the built-in ones, or ones registered over them — a
   * custom type that is sensitive, or holds rows or a section. The built-in
   * types need nothing.
   */
  types?: ValueTypeLookup;
  /**
   * The fields of a section loaded at run time (an embedded form by URL),
   * by the section's key (`billing`). Inline ones are read from the schema.
   */
  sections?: (key: string) => FieldDefinition[] | undefined;
}

/**
 * `values` without the values of sensitive fields, at any depth: a repeater's
 * sensitive columns from every row, a sensitive container's or embedded
 * form's fields whole. Keys no field holds are kept. `values` isn't changed.
 */
export function stripSensitiveValues(
  schema: Pick<FormSchema, 'fields'>,
  values: Record<string, unknown>,
  options: StripSensitiveOptions = {}
): Record<string, unknown> {
  const fields = Array.isArray(schema.fields) ? schema.fields : [];
  return strip(fields, values, { ...options, derived: derivedFromSensitive(fields, options) }, false, '');
}

type StripWith = StripSensitiveOptions & { derived?: Set<FieldDefinition> };

/**
 * The fields whose values are derived from a sensitive field's (F-19): a
 * computed field that reads one, a field a sensitive field's `copyToField`
 * writes, a `setValue` rule that tests one, and so on along a chain. Each
 * carried the value, or what it tells, past the rule. Core reads no
 * expressions, so a computed field reads every field its expression names,
 * even inside a string, and every field when it names one it can't see:
 * `$(name)`, `values[name]`, a function without `dependencies`.
 */
function derivedFromSensitive(fields: FieldDefinition[], options: StripSensitiveOptions): Set<FieldDefinition> {
  const all: FieldDefinition[] = [];
  const names = new Set<string>();
  const derived = new Set<FieldDefinition>();
  const mark = (field: FieldDefinition) => {
    names.add(getFieldKey(field));
    names.add(field.id);
  };
  const visit = (list: FieldDefinition[], inherited: boolean, prefix: string) => {
    for (const field of list) {
      if (!field || typeof field !== 'object') continue;
      const sensitive = inherited || isSensitiveField(field, options.types);
      all.push(field);
      if (sensitive) mark(field);
      const key = getFieldKey(field);
      const sectionFields = valueTypeOf(field.type, options.types).sectionFields;
      const section = prefix ? `${prefix}.${key}` : key;
      const inner = sectionFields && (options.sections?.(section) ?? sectionFields(field));
      if (inner) visit(inner, sensitive, section);
      else if (field.children?.length) visit(field.children, sensitive, prefix);
    }
  };
  visit(fields, false, '');
  const byName = (ref: unknown) => all.find((field) => field.id === ref || getFieldKey(field) === ref);
  const reads = (when: ConditionalWhen | undefined): boolean =>
    !!when && (names.has(when.field) || !!when.and?.some(reads) || !!when.or?.some(reads));
  const derive = (field: FieldDefinition | undefined) => {
    if (field && !names.has(field.id) && !derived.has(field)) {
      derived.add(field);
      mark(field);
      grew = true;
    }
  };

  let grew = names.size > 0;
  while (grew) {
    grew = false;
    for (const field of all) {
      const spec = field.computed;
      if (spec) {
        const declared = [...(spec.dependencies ?? []), ...(field.dependencies ?? [])];
        const expression = spec.expression;
        if (
          declared.some((ref) => names.has(ref)) ||
          (typeof expression === 'string' ? namesAny(expression, names) : !declared.length)
        ) {
          derive(field);
        }
      }
      for (const rule of field.conditions ?? []) {
        if (!reads(rule?.when)) continue;
        for (const branch of [rule.then, rule.else]) {
          if (branch?.action === 'setValue') derive(branch.target ? byName(branch.target) : field);
        }
      }
      if (names.has(field.id)) {
        for (const spec of Object.values(field.actions ?? {}).flat()) {
          if (spec?.type === 'copyToField') derive(byName(spec.params?.targetField));
        }
      }
    }
  }
  return derived;
}

/** Whether an expression names any of `names`, or reads a field by a name it works out. */
function namesAny(expression: string, names: Set<string>): boolean {
  if (/\$\s*\((?!\s*(['"])[^'"]*\1\s*\))|values\s*\[(?!\s*(['"])[^'"]*\2\s*\])/.test(expression)) return true;
  const part = /[\w$]/;
  for (const name of names) {
    for (let at = expression.indexOf(name); at >= 0; at = expression.indexOf(name, at + 1)) {
      if (!part.test(expression[at - 1] ?? '') && !part.test(expression[at + name.length] ?? '')) return true;
    }
  }
  return false;
}

/**
 * `record` — the object holding `fields`' values — without the sensitive
 * ones. `inherited`: a container around them is sensitive. `prefix`: the key
 * of the section the record is, for sections loaded at run time.
 */
function strip(fields: FieldDefinition[], record: Values, options: StripWith, inherited: boolean, prefix: string): Values {
  let out = record;
  /** Write once a key changes, on a copy of the record. */
  const write = (key: string, value: unknown) => {
    if (out === record) out = { ...record };
    if (value === undefined) delete out[key];
    else writeOwn(out, key, value);
  };

  for (const field of fields) {
    if (!field || typeof field !== 'object') continue;
    const sensitive = inherited || isSensitiveField(field, options.types) || !!options.derived?.has(field);
    const shape = valueTypeOf(field.type, options.types);
    const key = getFieldKey(field);
    const sectionKey = prefix ? `${prefix}.${key}` : key;

    if (shape.sectionFields) {
      // An embedded form: its value is a record of the section's own fields.
      if (!hasOwn(out, key)) continue;
      if (sensitive) {
        write(key, undefined);
        continue;
      }
      const inner = options.sections?.(sectionKey) ?? shape.sectionFields(field);
      const value = out[key];
      if (inner && isRecord(value)) {
        const stripped = strip(inner, value, options, false, sectionKey);
        if (stripped !== value) write(key, stripped);
      }
      continue;
    }

    if (shape.ownsChildValues) {
      // A repeater: its children are the columns of every row.
      if (!hasOwn(out, key)) continue;
      if (sensitive) {
        write(key, undefined);
        continue;
      }
      const rows = out[key];
      if (Array.isArray(rows) && field.children?.length) {
        const stripped = rows.map((row) => (isRecord(row) ? strip(field.children!, row, options, false, '') : row));
        if (stripped.some((row, index) => row !== rows[index])) write(key, stripped);
      }
      continue;
    }

    if (sensitive && hasOwn(out, key)) write(key, undefined);
    // A layout container: its fields' values sit beside it.
    if (field.children?.length) {
      const stripped = strip(field.children, out, options, sensitive, prefix);
      if (stripped !== out) out = stripped;
    }
  }
  return out;
}
