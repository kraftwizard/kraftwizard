import type { FormState, FormStore, ValidatorFunction } from '../types';
import type { FormSchema, FieldDefinition, ValidationRule } from '../types/schema';
import { getFieldKey, walkValueFields, buildRefToKeyMap, itemFieldPath } from '../utils/fieldKey';
import { deleteIn, getIn, hasIn, hasOwn, isRecord, overlaySections, readOwn, setIn, writeOwn, type Values } from '../utils/valuePath';
import { isFieldList } from '../utils/schemaShape';
import { migrateSchema } from '../utils/migrateSchema';
import { shared } from '../utils/singleton';
import { evaluateFieldConditions } from '../engine/conditionalEngine';
import { resolveFieldState } from '../engine/effectiveField';
import { computeFieldValue, computedValue, hasExpressionEvaluator } from '../engine/computedEngine';
import { derivesValue, findComputedCycles, sameValue } from './derivedValues';
import { t } from '../engine/i18nEngine';
import { resolveDateBound, todayIn, withToday } from '../utils/date';
import { testPattern } from '../utils/safePattern';
import { isEmailAddress } from '../utils/email';
import { sameOptionValue } from '../utils/options';
import { withFixedRows } from '../utils/tableColumns';
import type { ValueKind } from '../registry/serverTypes';
import type { stripSensitiveValues } from '../utils/sensitiveValues';
import {
  componentRegistry,
  resolveDefaultValue,
  isInputType,
  type FieldTypeRegistry,
  type FieldTypeDescriptor,
} from '../registry';

/**
 * Where a field's value lives and what its conditions read: the form itself,
 * or the section of an embedded form.
 */
interface Scope {
  /** Path of the section's record in `values`; empty for the form itself. */
  path: readonly string[];
  /** Resolves a reference written in this scope to a key in it. */
  resolveRef: (ref: string) => string;
}

/**
 * Sections nest (an embedded form can embed another), and an inline schema is
 * a finite tree — but a hostile one need not be a shallow one.
 */
const MAX_SECTION_DEPTH = 8;

/**
 * A field plus everything the store needs to act on it, resolved once at
 * construction rather than re-derived on every keystroke.
 */
interface CompiledField {
  field: FieldDefinition;
  /**
   * The key its value, error and touched state are kept under: `name ?? id`,
   * or `billing.street` for a field of the section an embed named `billing`
   * holds.
   */
  key: string;
  /** Where the value sits in `values`: `[key]`, or `['billing', 'street']`. */
  path: readonly string[];
  /** Whether this field holds a value at all. Headings and dividers do not. */
  isInput: boolean;
  /** Validation rules including the one implied by `props.required`. */
  rules: ValidationRule[];
  /** A tick box or switch: its type's default value is a boolean. */
  booleanValue: boolean;
  /** The type's own test for an unanswered value, bound to this field. */
  isEmpty?: (value: unknown) => boolean;
  /**
   * Later fields with the same key — a schema mistake `validateSchema`
   * reports. They share this field's value, and it must pass their rules
   * too: the last one used to replace the rest, so a required "email" beside
   * an optional one submitted empty.
   */
  twins?: CompiledField[];
  /**
   * The containers around this field within its scope, outermost first — for
   * a repeater's item field, the ones inside its item template. The renderer
   * drops a hidden container's whole subtree, so the field is on screen only
   * while every one of them is visible.
   */
  ancestors: readonly FieldDefinition[];
  /** The scope its conditions are evaluated in. */
  scope: Scope;
  /** For a field of an embedded form's section: the embed holding it. */
  section?: CompiledField;
  /**
   * For a field that holds a section (an embedded form): the keys of the
   * section's own fields, once it has them.
   */
  sectionKeys?: string[];
  /**
   * For an `ownsChildValues` container (a repeater): the value fields of its
   * item template, each validated once per item.
   */
  items?: CompiledField[];
}

function compileField(
  field: FieldDefinition,
  registry: FieldTypeRegistry,
  ancestors: readonly FieldDefinition[],
  scope: Scope,
  section?: CompiledField
): CompiledField {
  const descriptor = registry.get(field.type);
  const localKey = getFieldKey(field);
  const holdsSection = typeof descriptor?.sectionFields === 'function';
  const entry: CompiledField = {
    field,
    key: section ? `${section.key}.${localKey}` : localKey,
    path: [...scope.path, localKey],
    // A section's record is a value even though the embed is no input.
    isInput: isInputType(descriptor) || holdsSection,
    rules: compileRules(field, descriptor),
    booleanValue: typeof resolveDefaultValue(descriptor, field) === 'boolean',
    isEmpty: descriptor?.isEmpty ? (value) => descriptor.isEmpty!(value, field) : undefined,
    ancestors,
    scope,
    section,
  };
  if (holdsSection) entry.sectionKeys = [];
  const itemFields = descriptor?.itemFields?.(field) ?? (descriptor?.ownsChildValues ? field.children : undefined);
  if (itemFields?.length) {
    const items: CompiledField[] = [];
    // Item fields are keyed within their item; their conditions read the
    // container's scope with the item's own values in front.
    walkValueFields(itemFields, registry, (child, childAncestors) => {
      const compiledChild = compileField(child, registry, childAncestors, scope);
      if (compiledChild.isInput) items.push(compiledChild);
    });
    entry.items = items;
  }
  return entry;
}

/** How many embedded forms enclose an entry's section. */
function sectionDepth(entry: CompiledField): number {
  let depth = 0;
  for (let section = entry.section; section; section = section.section) depth += 1;
  return depth;
}

/**
 * Compile a list of fields into `compiled`, under `section` when they are an
 * embedded form's. A section embedded inline is compiled with them.
 */
function compileFields(
  compiled: Map<string, CompiledField>,
  fields: FieldDefinition[],
  registry: FieldTypeRegistry,
  scope: Scope,
  section?: CompiledField
): void {
  // Value-level walk: a repeater's template fields live inside its array
  // value, not beside it. They are compiled as the repeater's `items`.
  walkValueFields(fields, registry, (field, ancestors) => {
    const entry = compileField(field, registry, ancestors, scope, section);
    const first = compiled.get(entry.key);
    if (first?.isInput && entry.isInput && !first.sectionKeys && !entry.sectionKeys) {
      (first.twins ??= []).push(entry);
      return;
    }
    compiled.set(entry.key, entry);
    section?.sectionKeys?.push(entry.key);
    if (entry.sectionKeys) {
      const inline = registry.get(field.type)?.sectionFields?.(field);
      if (inline !== undefined) compileSection(compiled, entry, inline, registry);
    }
  });
}

/**
 * Compile the fields of the section `container` holds. References written
 * inside it resolve to its own fields first, then to the enclosing scope's.
 */
function compileSection(
  compiled: Map<string, CompiledField>,
  container: CompiledField,
  fields: unknown,
  registry: FieldTypeRegistry
): void {
  if (!isFieldList(fields) || sectionDepth(container) >= MAX_SECTION_DEPTH) return;
  const refToKey = buildRefToKeyMap({ fields });
  const outer = container.scope.resolveRef;
  const scope: Scope = {
    path: container.path,
    resolveRef: (ref) => refToKey.get(ref) ?? outer(ref),
  };
  compileFields(compiled, fields, registry, scope, container);
}

/** Remove a section's fields, nested sections included, and return their keys. */
function dropSection(compiled: Map<string, CompiledField>, container: CompiledField): string[] {
  const dropped: string[] = [];
  for (const key of container.sectionKeys ?? []) {
    const entry = compiled.get(key);
    if (entry?.sectionKeys) dropped.push(...dropSection(compiled, entry));
    compiled.delete(key);
    dropped.push(key);
  }
  container.sectionKeys = [];
  return dropped;
}

/** The value a compiled field currently holds. */
const valueAt = (entry: CompiledField, values: Values) => getIn(values, entry.path);

/** Whether none of `fields` is hidden by its own conditions. */
const allVisible = (
  fields: readonly FieldDefinition[],
  values: Values,
  resolveRef: (ref: string) => string
) => fields.every((field) => evaluateFieldConditions(field.conditions, values, resolveRef).visible);

/**
 * Compile a field's validation rules.
 *
 * `props.required` used to only paint a CSS asterisk: `validateField` returned
 * early whenever `field.validation` was absent, so a required field with no
 * explicit rule array never validated. The implied rule is materialised here.
 *
 * `propsOverride` is what a `setProps` rule sets right now. A rule that sets
 * `required` decides it, a declared `required` rule included, and the type's
 * implied rules follow the props the rule sets (a `min` set for team plans).
 */
function compileRules(
  field: FieldDefinition,
  descriptor?: FieldTypeDescriptor,
  propsOverride?: Record<string, unknown>
): ValidationRule[] {
  const props = { ...field.props, ...propsOverride };
  const decidesRequired = propsOverride !== undefined && 'required' in propsOverride;
  const declared = (field.validation ?? []).filter(
    (rule) => !(decidesRequired && !props.required && rule.type === 'required')
  );
  const declaredTypes = new Set(declared.map((r) => r.type));
  const rules: ValidationRule[] = [];

  if (props.required && !declaredTypes.has('required')) {
    rules.push({ type: 'required' });
  }
  rules.push(...declared);

  // Rules the type implies from its props (email format, number bounds, …).
  // A rule the author declared wins over an implied one of the same type.
  const implied = { ...descriptor?.defaultProps, ...props };
  for (const rule of descriptor?.impliedRules?.(implied) ?? []) {
    if (!declaredTypes.has(rule.type)) rules.push(rule);
  }
  return rules;
}

function compileSchema(
  schema: FormSchema,
  registry: FieldTypeRegistry,
  scope: Scope
): Map<string, CompiledField> {
  const compiled = new Map<string, CompiledField>();
  compileFields(compiled, schema.fields, registry, scope);
  return compiled;
}

/**
 * `values` with only what the form's input fields hold: each field's value
 * under its key, a repeater's rows with only their template's keys, an
 * embedded form's record with only its fields'. What a request adds beyond
 * that — `role: 'admin'`, `__proto__` — is not the form's to pass on.
 */
export function pickKnownValues(schema: FormSchema, registry: FieldTypeRegistry, values: Values): Values {
  const refToKey = buildRefToKeyMap(schema);
  const compiled = compileSchema(schema, registry, { path: [], resolveRef: (ref) => refToKey.get(ref) ?? ref });
  let out: Values = {};
  for (const entry of compiled.values()) {
    // A section's record is rebuilt from its own fields below.
    if (!entry.isInput || entry.sectionKeys || !hasIn(values, entry.path)) continue;
    let value = getIn(values, entry.path);
    if (entry.items && Array.isArray(value)) {
      const keys = entry.items.map((item) => item.key);
      value = value.map((record) => {
        if (!isRecord(record)) return record;
        const kept: Values = {};
        for (const key of keys) if (hasOwn(record, key)) writeOwn(kept, key, record[key]);
        return kept;
      });
    }
    out = setIn(out, entry.path, value);
  }
  return out;
}

/**
 * `values` with what a request may not set put back: a fixed table's rows and
 * read-only cells, and a read-only field's preset. The form's controls can't
 * change them; a request can.
 */
export function withFixedPresets(schema: FormSchema, registry: FieldTypeRegistry, values: Values): Values {
  const refToKey = buildRefToKeyMap(schema);
  const compiled = compileSchema(schema, registry, { path: [], resolveRef: (ref) => refToKey.get(ref) ?? ref });
  let out = values;
  for (const { field, path } of compiled.values()) {
    if (field.props?.fixedRows) out = setIn(out, path, withFixedRows(field, getIn(out, path)));
    else if (field.props?.readOnly && field.defaultValue !== undefined) out = setIn(out, path, field.defaultValue);
  }
  return out;
}

/** The value a field starts with when nothing was supplied for it. */
function defaultValueOf(entry: CompiledField, registry: FieldTypeRegistry): unknown {
  // A section starts as an empty record its fields fill in.
  if (entry.sectionKeys) return {};
  if (entry.field.defaultValue !== undefined) return entry.field.defaultValue;
  // Typed per field type, from the registry — `file` wants [], `matrix`
  // wants {}, and so on. Previously everything not explicitly listed
  // defaulted to '', which broke every structured field.
  return resolveDefaultValue(registry.get(entry.field.type), entry.field);
}

function createInitialState(
  compiled: Map<string, CompiledField>,
  registry: FieldTypeRegistry,
  initialValues?: Record<string, unknown>
): FormState {
  let values: Values = {};
  const errors: Record<string, string | undefined> = {};
  const touched: Record<string, boolean> = {};
  const dirty: Record<string, boolean> = {};

  // A section's record precedes its fields in `compiled`, so each field is
  // written into a record that already exists.
  for (const [key, entry] of compiled) {
    // Layout and display fields hold no value; seeding them polluted the
    // submitted payload with empty strings for every heading and divider.
    if (!entry.isInput) continue;

    let value: unknown;
    if (entry.sectionKeys) {
      // Start from the record supplied for the section, so keys it has no
      // field for (a record id from the host's database) are kept.
      const given = initialValues ? getIn(initialValues, entry.path) : undefined;
      value = isRecord(given) ? { ...given } : {};
    } else if (initialValues && hasIn(initialValues, entry.path)) {
      value = getIn(initialValues, entry.path);
    } else {
      value = defaultValueOf(entry, registry);
    }
    // `values` is built here, so a top-level key is written in place rather
    // than copying the whole object once per field.
    if (entry.path.length === 1) writeOwn(values, key, value);
    else values = setIn(values, entry.path, value);

    writeOwn(errors, key, undefined);
    writeOwn(touched, key, false);
    writeOwn(dirty, key, false);
  }

  return {
    values,
    errors,
    touched,
    dirty,
    isSubmitting: false,
    isValidating: false,
    isValid: true,
    isDirty: false,
    submitCount: 0,
    submitError: undefined,
  };
}

/**
 * Whether a value counts as "nothing entered" for `required`.
 *
 * - `false` is blank: a required checkbox or switch means "must be ticked",
 *   as with HTML's `required` on a checkbox. Treating `false` as a value let
 *   an unticked required consent box submit.
 * - Collections are blank when everything in them is. A repeater seeds its
 *   `minItems` rows and a table its `minRows`, so a required one was never
 *   an empty array — it was `[{}]`, and passed with nothing filled in. The
 *   same holds for a date range of `{ start: '', end: '' }`.
 * - Only plain objects are inspected. A `Date` or `File` has no own keys and
 *   used to read as an empty object, failing `required` while holding a value.
 */
function isBlank(value: unknown, falseIsBlank = false): boolean {
  // Spaces alone are no answer: a "required" name of "   " passed.
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) return true;
  // Unticked is blank for a tick box ("you must accept the terms"); for a
  // Yes/No choice whose No is `false`, false is an answer.
  if (value === false) return falseIsBlank;
  if (Array.isArray(value)) return value.every((item) => isBlank(item));
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return false;
    return Object.values(value as Record<string, unknown>).every((item) => isBlank(item));
  }
  return false;
}

type Translate = (key: string, params?: Record<string, string | number>) => string;

/** What a rule needs to know about the field it checks. */
interface RuleTarget {
  /** A tick box or switch, whose value is `true` or `false`. */
  booleanValue: boolean;
  /** The type's own test for an unanswered value (`FieldTypeDescriptor.isEmpty`). */
  isEmpty?: (value: unknown) => boolean;
}

/** The calendar dates a date-ish value holds: a date, or a range's ends. */
function datesOf(value: unknown): string[] {
  if (typeof value === 'string' && value) return [value.slice(0, 10)];
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const { start, end } = value as { start?: unknown; end?: unknown };
    return [start, end].filter((d): d is string => typeof d === 'string' && Boolean(d)).map((d) => d.slice(0, 10));
  }
  return [];
}

const asNumber = (value: unknown) =>
  typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;

/** Whether `value` has the shape `kind` names. */
function isKind(value: unknown, kind: ValueKind): boolean {
  const scalar = (item: unknown) => typeof item === 'string' || typeof item === 'boolean' || (typeof item === 'number' && Number.isFinite(item));
  switch (kind) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'choice':
      return scalar(value);
    case 'choices':
      return Array.isArray(value) && value.every(scalar);
    case 'record':
      return isRecord(value);
    case 'records':
      return Array.isArray(value) && value.every(isRecord);
    default:
      return true;
  }
}

/**
 * Built-in validators. Default messages come from the form's locale
 * (`validation.*` in the i18n catalogue); a rule's own `message` wins.
 */
const builtInValidators: Record<
  string,
  (value: unknown, rule: ValidationRule, msg: Translate, field: RuleTarget) => string | undefined
> = {
  required: (value, rule, msg, field) =>
    (field.isEmpty ? field.isEmpty(value) : isBlank(value, field.booleanValue))
      ? rule.message || msg('validation.required')
      : undefined,
  // On a list — a multi-select, a checkbox group, tags — the length is how
  // many are chosen: "choose two or three toppings" went unenforced.
  minLength: (value, rule, msg) => {
    if (Array.isArray(value)) {
      return value.length > 0 && value.length < Number(rule.value)
        ? rule.message || msg('validation.minItems', { min: Number(rule.value) })
        : undefined;
    }
    if (typeof value === 'string' && value.length > 0 && value.length < Number(rule.value)) {
      return rule.message || msg('validation.minLength', { min: Number(rule.value) });
    }
    return undefined;
  },
  maxLength: (value, rule, msg) => {
    if (Array.isArray(value)) {
      return value.length > Number(rule.value)
        ? rule.message || msg('validation.maxItems', { max: Number(rule.value) })
        : undefined;
    }
    if (typeof value === 'string' && value.length > Number(rule.value)) {
      return rule.message || msg('validation.maxLength', { max: Number(rule.value) });
    }
    return undefined;
  },
  min: (value, rule, msg) => {
    const n = asNumber(value);
    if (value !== null && value !== '' && !Number.isNaN(n) && n < Number(rule.value)) {
      return rule.message || msg('validation.min', { min: Number(rule.value) });
    }
    return undefined;
  },
  max: (value, rule, msg) => {
    const n = asNumber(value);
    if (value !== null && value !== '' && !Number.isNaN(n) && n > Number(rule.value)) {
      return rule.message || msg('validation.max', { max: Number(rule.value) });
    }
    return undefined;
  },
  pattern: (value, rule, msg) => {
    if (typeof value === 'string' && value && typeof rule.value === 'string' && rule.value) {
      // An invalid pattern, or one that could backtrack exponentially and
      // freeze the page as the user types, checks nothing (validateSchema
      // reports it); input past MAX_PATTERN_INPUT does not match.
      //
      // The whole value must match, as with HTML's `pattern`: `[0-9]{5}`
      // accepted "abc12345xyz".
      if (testPattern(`^(?:${rule.value})$`, value, rule.flags) === false) {
        return rule.message || msg('validation.pattern');
      }
    }
    return undefined;
  },
  email: (value, rule, msg) => {
    if (typeof value === 'string' && value) {
      if (!isEmailAddress(value)) return rule.message || msg('validation.email');
    }
    return undefined;
  },
  url: (value, rule, msg) => {
    if (typeof value === 'string' && value) {
      try {
        const url = new URL(value);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('scheme');
      } catch {
        return rule.message || msg('validation.url');
      }
    }
    return undefined;
  },
  /**
   * The value has the shape its type takes (`ValueKind`). Added by
   * `validateValues` only: the form's own controls cannot produce another
   * shape, but a request can, and a list or an object got past every rule
   * that reads text.
   */
  valueKind: (value, rule, msg) =>
    value === undefined || value === null || value === '' || isKind(value, rule.value as ValueKind)
      ? undefined
      : rule.message || msg('validation.invalid'),
  /**
   * The value is one of `rule.value`'s option values, or for a list, each of
   * its items is. Added by `validateValues` only, from the field's options
   * as they are when it checks.
   */
  oneOf: (value, rule, msg) => {
    const allowed = Array.isArray(rule.value) ? (rule.value as unknown[]) : [];
    const chosen = Array.isArray(value) ? value : value === undefined || value === null || value === '' ? [] : [value];
    return chosen.every((item) => allowed.some((option) => sameOptionValue(option, item)))
      ? undefined
      : rule.message || msg('validation.notAnOption');
  },
  /** An E.164 phone number, `+` and 7–15 digits. */
  phone: (value, rule, msg) => {
    if (typeof value === 'string' && value && !/^\+\d{7,15}$/.test(value)) {
      return rule.message || msg('validation.phone');
    }
    return undefined;
  },
  /** Earliest allowed date, `YYYY-MM-DD` or `'today'`. */
  minDate: (value, rule, msg) => {
    const bound = resolveDateBound(rule.value);
    if (bound && datesOf(value).some((d) => d < bound)) {
      return rule.message || msg('validation.minDate', { date: bound });
    }
    return undefined;
  },
  /** Latest allowed date, `YYYY-MM-DD` or `'today'`. */
  maxDate: (value, rule, msg) => {
    const bound = resolveDateBound(rule.value);
    if (bound && datesOf(value).some((d) => d > bound)) {
      return rule.message || msg('validation.maxDate', { date: bound });
    }
    return undefined;
  },
};

/**
 * Custom validator registry
 */
const customValidators = shared(
  'validators',
  () =>
    new Map<
      string,
      (
        value: unknown,
        rule: ValidationRule,
        values: Record<string, unknown>
      ) => string | undefined | Promise<string | undefined>
    >()
);

/**
 * Register a custom validator
 */
export function registerValidator(name: string, validator: ValidatorFunction) {
  customValidators.set(name, validator);
}

/** Rule types and validator names already reported, so each is said once. */
const reported = new Set<string>();
const reportOnce = (key: string, message: string) => {
  if (reported.has(key)) return;
  reported.add(key);
  console.error(message);
};

/**
 * The first failing rule's message, or `undefined` when all pass.
 *
 * A rule naming a validator nobody registered fails: a check that cannot
 * run is not a check that passed. It used to pass silently — a validator
 * registered after the form was built, or in a second copy of core, and
 * nothing was validated. An unknown rule type still checks nothing (it may
 * be a newer one), but each is reported once.
 */
async function runRules(
  value: unknown,
  rules: ValidationRule[],
  values: Values,
  msg: Translate,
  field: RuleTarget,
  today?: string
): Promise<string | undefined> {
  for (const rule of rules) {
    let error: string | undefined;
    if (rule.type in builtInValidators) {
      error = withToday(today, () => builtInValidators[rule.type](value, rule, msg, field));
    } else if (rule.validator) {
      const validator = customValidators.get(rule.validator);
      if (validator) {
        // A validator that throws (a lookup that lost its connection) fails
        // the field rather than the whole validation pass.
        try {
          error = await validator(value, rule, values);
        } catch (thrown) {
          console.error(`[KraftWizard] Validator "${rule.validator}" threw:`, thrown);
          error = msg('validation.unchecked');
        }
      } else {
        reportOnce(
          `validator:${rule.validator}`,
          `[KraftWizard] No validator "${rule.validator}" is registered, so fields using it fail validation. Register it with registerValidator() before the form is shown.`
        );
        error = msg('validation.unchecked');
      }
    } else {
      reportOnce(
        `type:${rule.type}`,
        `[KraftWizard] No rule type "${rule.type}" exists and the rule names no validator, so it checks nothing.`
      );
    }
    if (error) return error;
  }
  return undefined;
}

/** A container's value read as a list of item records. */
function itemsOf(value: unknown): Values[] {
  return Array.isArray(value)
    ? value.map((item) => (item && typeof item === 'object' ? (item as Values) : {}))
    : [];
}

export interface CreateFormStoreOptions {
  /** The values the form starts from, and returns to on `reset()`. */
  initialValues?: Record<string, unknown>;
  /**
   * Values to start from instead, over `initialValues` — input carried over
   * from a previous store — without making them what `reset()` returns to.
   */
  values?: Record<string, unknown>;
  onSubmit?: (values: Record<string, unknown>) => void | Promise<unknown>;
  onChange?: (values: Record<string, unknown>) => void;
  /** Called with validation errors on a failed submit, and on a thrown onSubmit. */
  onError?: (errors: Record<string, string>) => void;
  /** Field type registry; defaults to the global one. */
  registry?: FieldTypeRegistry;
  /**
   * The store this one replaces, for the same form with a changed schema:
   * touched state, errors (those set from outside still blocking a submit)
   * and the submit count are kept for every key this schema still holds.
   * Values are carried with `values`.
   */
  from?: { getState: () => FormStore };
  /**
   * Locale for default validation messages. A function is read at validation
   * time, so switching the form's language needs no new store.
   */
  locale?: string | (() => string | undefined);
  /**
   * The time zone `'today'` is read in, in date limits and conditions: an
   * IANA name such as `Pacific/Auckland`. The machine's own by default,
   * which in a browser is the respondent's; a server checking a submission
   * passes theirs.
   */
  timeZone?: string;
}

/** How the store writes its state: a partial state, or a function of the current one. */
export type SetFormState = (partial: Partial<FormStore> | ((state: FormStore) => Partial<FormStore>)) => void;
/** How the store reads its state. */
export type GetFormState = () => FormStore;

/**
 * The form store without the container that holds its state: how it starts
 * and every action, given `set` and `get`. `createFormStore` (./formStore)
 * holds it in zustand for the renderer; `validateValues` (../server) holds
 * it in a plain object, so a server checks a submission with the very code
 * the browser ran, and the server entry carries no zustand or React.
 */
export function formStoreState(
  schemaInput: FormSchema,
  options: CreateFormStoreOptions = {},
  internal: {
    alwaysValidate?: boolean;
    /**
     * The sensitive-field rule, for unfinished responses. Passed in by
     * `createFormStore`, so `validateValues`, which keeps none, doesn't carry
     * it; without it an unfinished response keeps nothing.
     */
    stripSensitive?: typeof stripSensitiveValues;
  } = {}
) {
  // The current schema contract; a no-op for a schema the provider migrated.
  const schema = migrateSchema(schemaInput);
  const {
    values: startValues,
    onSubmit,
    onChange,
    onError,
    registry = componentRegistry,
    locale,
  } = options;

  const msg: Translate = (key, params) =>
    t(key, params, typeof locale === 'function' ? locale() : locale);

  // 'today' in the respondent's zone, where the host knows it; else here.
  const { timeZone } = options;
  const today = () => (timeZone ? todayIn(timeZone) : undefined);

  const refToKey = buildRefToKeyMap(schema);

  /** Resolve a schema reference (id or name) to a value key. */
  const resolveRef = (ref: string) => refToKey.get(ref) ?? ref;

  const compiled = compileSchema(schema, registry, { path: [], resolveRef });

  /**
   * Whether a field is currently on screen: neither its own conditions nor
   * those of any container around it hide it.
   *
   * Its own conditions alone are not enough. A field inside a "Company
   * details" panel shown only to businesses has none; the panel does. Asking
   * only the field left it required while the renderer showed no panel, so
   * the form blocked submit on an error nobody could see or fix.
   */
  const visibleIn = (entry: CompiledField, values: Values): boolean =>
    withToday(today(), () =>
      allVisible([...entry.ancestors, entry.field], overlaySections(values, entry.scope.path), entry.scope.resolveRef)
    ) &&
    // A field of an embedded form is on screen only while the embed is.
    (!entry.section || visibleIn(entry.section, values));

  /**
   * The values as conditions and computed fields read them: a field that is
   * hidden reads as empty, and so does one hidden because of it, until
   * nothing changes. A hidden tick box still holding its default `true`
   * kept a field that depends on it required, which nobody could see; and a
   * server, given no value for the hidden box, filled in that default and
   * rejected what the browser had sent.
   */
  const conditionValuesCache = new WeakMap<Values, { values: Values; hidden: Set<CompiledField> }>();
  const conditionStateOf = (values: Values) => {
    const cached = conditionValuesCache.get(values);
    if (cached) return cached;
    const watched = [...compiled.values()].filter(
      (entry) => entry.isInput && (entry.section || [...entry.ancestors, entry.field].some((field) => field.conditions?.length))
    );
    let current = values;
    // The fields hidden here: emptying a field's own value never shows it
    // again ("show while empty" hides a list that has rows, and keeps it hidden).
    const hidden = new Set<CompiledField>();
    for (let pass = 0; pass <= watched.length; pass++) {
      let changed = false;
      for (const entry of watched) {
        if (hidden.has(entry) || getIn(current, entry.path) === undefined) continue;
        if (visibleIn(entry, current) || (entry.twins ?? []).some((twin) => visibleIn(twin, current))) continue;
        current = deleteIn(current, entry.path);
        hidden.add(entry);
        for (const twin of entry.twins ?? []) hidden.add(twin);
        changed = true;
      }
      if (!changed) break;
    }
    const state = { values: current, hidden };
    conditionValuesCache.set(values, state);
    return state;
  };
  const conditionValuesOf = (values: Values): Values => conditionStateOf(values).values;

  /** Whether a field is on screen, its conditions reading hidden fields as empty. */
  const isVisible = (entry: CompiledField, values: Values): boolean => {
    const { values: read, hidden } = conditionStateOf(values);
    return !hidden.has(entry) && visibleIn(entry, read);
  };

  /** The field and any sharing its key: one shown keeps the value. */
  const anyVisible = (entry: CompiledField, values: Values): boolean =>
    isVisible(entry, values) || (entry.twins ?? []).some((twin) => isVisible(twin, values));

  /** The repeaters, for parsing item paths. Refreshed when a section arrives. */
  const listContainers = () => [...compiled.values()].filter((entry) => entry.items?.length);
  let containers = listContainers();

  /**
   * The container, item index and template field an item path names. Parsed
   * against the known containers and template keys rather than by splitting
   * on dots, so a name that itself contains a dot still resolves.
   */
  const resolveItemPath = (path: string) => {
    for (const container of containers) {
      const prefix = `${container.key}.`;
      if (!path.startsWith(prefix)) continue;
      const match = /^(\d+)\.(.+)$/.exec(path.slice(prefix.length));
      const item = match && container.items!.find((candidate) => candidate.key === match[2]);
      if (item) return { container, index: Number(match![1]), item };
    }
    return undefined;
  };

  /** Every item path a container currently has, for its current items. */
  const itemPathsOf = (container: CompiledField, values: Values) =>
    itemsOf(valueAt(container, values)).flatMap((_, index) =>
      container.items!.map((item) => itemFieldPath(container.key, index, item.key))
    );

  /**
   * The values an item's conditions see: the container's scope, with the
   * item's own fields in front. "Show Serial number when Type is Hardware"
   * then reads the Type of the same item, not some top-level field.
   */
  const itemScope = (container: CompiledField, values: Values, record: Values) => ({
    ...overlaySections(conditionValuesOf(values), container.scope.path),
    ...record,
  });

  /** Where a key's value sits: a compiled field's path, else the key itself. */
  const pathOf = (key: string): readonly string[] => compiled.get(key)?.path ?? [key];

  // ---- Derived values ----------------------------------------------------
  // Computed fields and `setValue` rules, settled by the store on every
  // change (see `./derivedValues`).

  const NO_CHANGE = Symbol('no change');
  let derivedEntries: CompiledField[] = [];
  let itemDerivers: CompiledField[] = [];
  /** Computed fields left alone because their declared dependencies loop. */
  let cyclic = new Set<CompiledField>();
  let warnedNoEvaluator = false;
  let reportedUnsettled = false;

  const planDerivations = () => {
    const entries = [...compiled.values()];
    derivedEntries = entries.filter((entry) => entry.isInput && derivesValue(entry.field));
    itemDerivers = entries.filter((entry) => entry.items?.some((item) => derivesValue(item.field)));

    // A cycle in declared dependencies is refused outright, with its path.
    const nodes = [
      ...derivedEntries.filter((entry) => entry.field.computed).map((entry) => ({ entry, scope: entry.scope as object })),
      ...itemDerivers.flatMap((container) =>
        container.items!.filter((item) => item.field.computed).map((entry) => ({ entry, scope: container as object }))
      ),
    ];
    const cycles = findComputedCycles(
      nodes.map(({ entry, scope }) => ({ key: entry.key, field: entry.field, resolveRef: entry.scope.resolveRef, scope }))
    );
    const inCycle = new Set(cycles.flat());
    cyclic = new Set(nodes.map(({ entry }) => entry).filter((entry) => inCycle.has(entry.key)));
    if (cycles.length) {
      console.error(
        `[KraftWizard] Computed fields depend on each other in a cycle: ${cycles
          .map((cycle) => [...cycle, cycle[0]].join(' → '))
          .join('; ')}. They are not computed.`
      );
    }
  };
  planDerivations();

  /** What a derived field should hold now, or NO_CHANGE. */
  const derivedValueOf = (
    field: FieldDefinition,
    scoped: Values,
    resolve: (ref: string) => string,
    localKey: string
  ): unknown => {
    try {
      if (field.computed) {
        const { expression } = field.computed;
        if (typeof expression === 'string' && !hasExpressionEvaluator()) {
          // Warn once, not on every keystroke; leave the value as it is.
          if (!warnedNoEvaluator) {
            warnedNoEvaluator = true;
            computeFieldValue({ expression, dependencies: [] }, { values: scoped, field: { id: localKey, type: field.type } });
          }
          return NO_CHANGE;
        }
        // `self` reads the field's own value by its key. The server entry
        // computes through the same function, so the two agree.
        const value = computedValue(field, scoped, resolve, localKey, { pipes: schema.settings?.expressionPipes === true });
        // `undefined`: nothing could be computed; keep what is there.
        return value === undefined ? NO_CHANGE : value;
      }
      const { valueOverride } = withToday(today(), () => evaluateFieldConditions(field.conditions, scoped, resolve));
      return valueOverride === undefined ? NO_CHANGE : valueOverride;
    } catch (error) {
      console.error(`[KraftWizard] Could not derive the value of ${localKey}:`, error);
      return NO_CHANGE;
    }
  };

  /**
   * `input` with every derived value brought up to date. Each pass derives
   * every field once; a chain settles in as many passes as it is long, so a
   * form that still changes after that has a loop, and keeps the last values.
   */
  const derive = (input: Values): Values => {
    if (derivedEntries.length === 0 && itemDerivers.length === 0) return input;
    let values = input;
    const passes =
      derivedEntries.length + itemDerivers.reduce((n, c) => n + c.items!.length, 0) + 2;

    for (let pass = 0; pass < passes; pass++) {
      let changed = false;

      for (const entry of derivedEntries) {
        if (cyclic.has(entry)) continue;
        const next = derivedValueOf(
          entry.field,
          overlaySections(conditionValuesOf(values), entry.scope.path),
          entry.scope.resolveRef,
          getFieldKey(entry.field)
        );
        if (next !== NO_CHANGE && !sameValue(next, valueAt(entry, values))) {
          values = setIn(values, entry.path, next);
          changed = true;
        }
      }

      // A repeater's derived fields, per item: a row's own total.
      for (const container of itemDerivers) {
        const list = valueAt(container, values);
        if (!Array.isArray(list)) continue;
        let nextList: unknown[] = list;
        list.forEach((record, index) => {
          if (!isRecord(record)) return;
          let nextRecord: Values = record;
          for (const item of container.items!) {
            if (!derivesValue(item.field) || cyclic.has(item)) continue;
            const next = derivedValueOf(
              item.field,
              itemScope(container, values, nextRecord),
              container.scope.resolveRef,
              item.key
            );
            if (next !== NO_CHANGE && !sameValue(next, nextRecord[item.key])) {
              nextRecord = { ...nextRecord, [item.key]: next };
            }
          }
          if (nextRecord !== record) {
            if (nextList === list) nextList = [...list];
            nextList[index] = nextRecord;
          }
        });
        if (nextList !== list) {
          values = setIn(values, container.path, nextList);
          changed = true;
        }
      }

      if (!changed) return values;
    }

    if (!reportedUnsettled) {
      reportedUnsettled = true;
      console.error(
        '[KraftWizard] Derived values did not settle: computed fields or setValue rules undo each other in a cycle. The form keeps the last values.'
      );
    }
    return values;
  };

  /** A fresh state with its derived values computed — not edits, so nothing turns dirty. */
  const withDerived = (state: FormState): FormState => ({ ...state, values: derive(state.values) });

  /** The latest validation run of each field, so an older one is discarded. */
  const validationRuns = new Map<string, number>();

  /**
   * Errors set from outside — a server's answer, an action — by key. They
   * used to be overwritten by the next validation and never block a submit,
   * so a form the server had just rejected could be sent again unchanged. One
   * stands until the user changes that field, and blocks submit meanwhile
   * (unless its field is hidden or disabled, so cannot be corrected).
   */
  const manualErrors = new Map<string, string>();

  /**
   * Whether this form holds `key`: a field's key, or a repeater row's field
   * (`lines.0.sku`).
   */
  const holdsKey = (key: string): boolean => {
    if (compiled.has(key)) return true;
    for (const entry of compiled.values()) {
      if (!entry.items || !key.startsWith(`${entry.key}.`)) continue;
      const row = /^\d+\.(.+)$/.exec(key.slice(entry.key.length + 1));
      if (row && entry.items.some((item) => item.key === row[1])) return true;
    }
    return false;
  };

  /**
   * Forget the outside errors on `key` and on anything inside it, unless
   * `kept` says that one still stands.
   */
  const dropManualErrors = (key: string, kept?: (path: string) => boolean): Record<string, undefined> => {
    const cleared: Record<string, undefined> = {};
    for (const path of [...manualErrors.keys()]) {
      if ((path === key || path.startsWith(`${key}.`)) && !kept?.(path)) {
        manualErrors.delete(path);
        writeOwn(cleared, path, undefined);
      }
    }
    return cleared;
  };

  /**
   * The state the form starts from given `source`, keeping the keys of the
   * host's values that no field holds — the `id: 42` of the record being
   * edited, which used to be dropped and so missing from the submit.
   */
  const startingState = (source: Values | undefined): FormState => {
    const state = withDerived(createInitialState(compiled, registry, source));
    for (const [key, value] of Object.entries(baseline ?? {})) {
      if (!hasOwn(state.values, key) && !compiled.has(key)) writeOwn(state.values, key, value);
    }
    // UI state given to start from — the step a wizard opens on, the open
    // tab — was dropped with the other non-input keys, so it could not be
    // restored.
    for (const entry of compiled.values()) {
      if (!entry.isInput && source && hasIn(source, entry.path)) {
        state.values = setIn(state.values, entry.path, getIn(source, entry.path));
      }
    }
    return state;
  };

  /** What `reset()` returns to; `reset(values)` replaces it. */
  let baseline = options.initialValues;
  /**
   * The values as the form started, which a field is dirty against: typing
   * a value and then deleting it left the field dirty for good.
   */
  let pristine = startingState(baseline).values;
  const isChanged = (key: string, values: Values) =>
    !sameValue(getIn(values, pathOf(key)), getIn(pristine, pathOf(key)));
  const initialState = startValues ? startingState({ ...baseline, ...startValues }) : startingState(baseline);
  // Input carried over from a previous store is still an edit.
  if (startValues) {
    for (const key of Object.keys(initialState.dirty)) writeOwn(initialState.dirty, key, isChanged(key, initialState.values));
    initialState.isDirty = Object.values(initialState.dirty).some(Boolean);
  }

  // The form rebuilt for a changed schema — settings help that loads late, a
  // field added by a feature flag — keeps where the user is, not only what
  // they typed: a field blurred before the rebuild lost its error, and an
  // error from the server stopped blocking a submit. Kept for every key the
  // new schema still holds; dropped for fields that are gone. The old
  // store's own errors were found under the old schema, whose rules may be
  // gone, and showed "needs attention" for nothing (F-13): a touched field's
  // stays on screen only until it is checked again under this one, at once,
  // and an untouched field's, which nobody saw, is dropped.
  /** A submit still running in the store this one replaces (`from`). */
  let adopted: Promise<void> | null = null;
  /** The fields to check again under this schema, once the store is made. */
  const recheck: string[] = [];
  if (options.from) {
    const previous = options.from.getState();
    for (const [key, touched] of Object.entries(previous.touched)) {
      if (touched && holdsKey(key)) {
        writeOwn(initialState.touched, key, true);
        recheck.push(key);
        const error = readOwn(previous.errors, key);
        if (error) writeOwn(initialState.errors, key, error);
      }
    }
    for (const [key, error] of outsideErrorsOf.get(options.from) ?? []) {
      if (!holdsKey(key)) continue;
      manualErrors.set(key, error);
      writeOwn(initialState.errors, key, error);
    }
    initialState.submitCount = previous.submitCount;
    initialState.isValid = Object.values(initialState.errors).every((error) => !error);
    // A submit still running in the store this one replaces is this one's
    // too: a second press while it ran called `onSubmit` again.
    adopted = submitsOf.get(options.from)?.() ?? null;
    if (adopted) initialState.isSubmitting = true;
  }

  /**
   * The rules a field is validated by right now, from its effective props —
   * or `null` while it is disabled, statically or by a condition. A disabled
   * control cannot be corrected, so, as in HTML, it is not validated: "disable
   * Shipping address when Same as billing is ticked" used to leave a required,
   * empty, uneditable field blocking submit. Its value is still submitted.
   */
  const activeRules = (
    entry: CompiledField,
    scopeValues: Values,
    resolve: (ref: string) => string
  ): ValidationRule[] | null => {
    if (!entry.field.conditions?.length) return entry.field.props?.disabled ? null : entry.rules;
    const descriptor = registry.get(entry.field.type);
    const state = withToday(today(), () => resolveFieldState(entry.field, scopeValues, resolve, descriptor));
    if (state.disabled) return null;
    return state.propsOverride ? compileRules(entry.field, descriptor, state.propsOverride) : entry.rules;
  };

  /** Whether one template field is on screen in one item. */
  const itemFieldVisible = (container: CompiledField, item: CompiledField, scoped: Values) =>
    allVisible([...item.ancestors, item.field], scoped, container.scope.resolveRef);

  /**
   * The payload a consumer actually receives.
   *
   * Not simply `values`: a couple of non-input types keep working state there.
   * The wizard stores its current step index under its own key, so a three-step
   * form submitted `{ …, signupWizard: 2 }` — UI state sitting in the middle of
   * business data. Keys absent from the schema are kept, because an action or
   * the host deliberately put them there.
   *
   * Fields conditions hide are left out, with any section or repeater item
   * field a condition hides, unless `settings.submitHiddenFields` asks for
   * them. A value typed while a field was shown — an SSN, before the user
   * switched country — used to reach the backend after the field was hidden.
   */
  const collectSubmittableValues = (values: Values) => {
    let out: Values = {};
    for (const [key, value] of Object.entries(values)) {
      const entry = compiled.get(key);
      if (entry && !entry.isInput) continue;
      writeOwn(out, key, value);
    }
    if (schema.settings?.submitHiddenFields) return out;

    for (const entry of compiled.values()) {
      if (!entry.isInput) continue;
      if (!anyVisible(entry, values)) {
        out = deleteIn(out, entry.path);
        continue;
      }
      if (!entry.items?.length) continue;
      const items = valueAt(entry, values);
      if (!Array.isArray(items)) continue;
      const pruned = items.map((record) => {
        if (!isRecord(record)) return record;
        const scoped = itemScope(entry, values, record);
        let kept: Values = record;
        for (const item of entry.items!) {
          if (!itemFieldVisible(entry, item, scoped)) kept = deleteIn(kept, [item.key]);
        }
        return kept;
      });
      if (pruned.some((record, index) => record !== items[index])) {
        out = setIn(out, entry.path, pruned);
      }
    }
    return out;
  };

  /** Sections loaded at run time (`registerSection`), by their key, for the sensitive-field rule. */
  const registeredSections = new Map<string, FieldDefinition[]>();

  /**
   * What an unfinished response keeps: the submittable values, without
   * sensitive fields — by the rule `stripSensitiveValues` applies on a
   * server, so the two can't disagree.
   */
  const collectPartialValues = (values: Values) =>
    internal.stripSensitive?.(schema, collectSubmittableValues(values), {
      types: registry,
      sections: (key) => registeredSections.get(key),
    }) ?? {};

  const init = (set: SetFormState, get: GetFormState): FormStore => {
    /**
     * Notify the host after the state transition, never inside the zustand
     * updater — a parent `setState` during the reducer is a render-phase
     * side effect.
     */
    const notifyChange = (values: Record<string, unknown>) => {
      if (onChange) onChange(values);
    };

    /** Write errors by key, as validation finds them. */
    const writeErrors = (errors: Record<string, string | undefined>) =>
      set((state) => {
        const newErrors = { ...state.errors, ...errors };
        return { errors: newErrors, isValid: Object.values(newErrors).every((e) => !e) };
      });

    /** Validate one template field of one item. */
    const validateItemField = async (
      container: CompiledField,
      index: number,
      item: CompiledField
    ): Promise<boolean> => {
      const path = itemFieldPath(container.key, index, item.key);
      // Latest wins, per item field, as for any field.
      const run = (validationRuns.get(path) ?? 0) + 1;
      validationRuns.set(path, run);
      const { values } = get();
      const record = itemsOf(valueAt(container, values))[index];
      // Not validated: an item that no longer exists, a field hidden or
      // disabled in this item, or anything in a hidden or disabled repeater.
      let error: string | undefined;
      if (record && isVisible(container, values)) {
        const containerScope = overlaySections(conditionValuesOf(values), container.scope.path);
        const scoped = itemScope(container, values, record);
        const rules =
          activeRules(container, containerScope, container.scope.resolveRef) !== null &&
          itemFieldVisible(container, item, scoped)
            ? activeRules(item, scoped, container.scope.resolveRef)
            : null;
        if (rules) error = await runRules(record[item.key], rules, scoped, msg, item, today());
      }
      if (validationRuns.get(path) !== run) return !readOwn(get().errors, path);
      // An outside error on a field the user can correct stands.
      if (!error && record && isVisible(container, values)) error = manualErrors.get(path);
      writeErrors({ [path]: error });
      return !error;
    };

    /** Drop item errors a container no longer has items for. */
    const clearItemErrors = (container: CompiledField, keep: Set<string> = new Set()) => {
      const stale: Record<string, undefined> = {};
      for (const [path, message] of Object.entries(get().errors)) {
        if (message && !keep.has(path) && resolveItemPath(path)?.container === container) {
          writeOwn(stale, path, undefined);
        }
      }
      if (Object.keys(stale).length) writeErrors(stale);
    };

    // The submit currently running, which a second submit joins: one taken
    // over from the store this one replaces, until it settles.
    if (adopted) {
      const handedOver: Promise<void> = adopted.then(
        () => undefined,
        () => undefined
      ).finally(() => {
        if (inFlight === handedOver) inFlight = null;
        set({ isSubmitting: false });
      });
      inFlight = handedOver;
    }

    /**
     * Validate, then hand the payload to `onSubmit`.
     *
     * A rejecting `onSubmit` is reported to `onError` as `{ _form }`, kept in
     * `submitError` until the next submit, and then rethrown, so a caller of
     * `submit()` can tell. The form's own callers — the renderer, the
     * wizard's Finish, the `submit` action — catch it: it has been reported
     * already, and uncaught it surfaced as an unhandled rejection besides.
     */
    const runSubmit = async () => {
      set((state) => ({ isSubmitting: true, submitCount: state.submitCount + 1, submitError: undefined }));
      let checked: Values | undefined;

      try {
        // `validateOnSubmit: false` lets a form submit unchecked in the
        // browser; a server checking a submission checks it regardless.
        if (internal.alwaysValidate || schema.settings?.validateOnSubmit !== false) {
          // Mark every input touched first. Without this the renderer
          // suppresses errors on untouched fields, so submitting a blank
          // required form was blocked with nothing shown to the user.
          set((state) => {
            const touched = { ...state.touched };
            for (const entry of compiled.values()) {
              if (entry.isInput) writeOwn(touched, entry.key, true);
              if (entry.items) {
                for (const path of itemPathsOf(entry, state.values)) writeOwn(touched, path, true);
              }
            }
            return { touched };
          });

          // Inputs stay editable while a slow validator runs, and what was
          // typed meanwhile was submitted unchecked. So the values checked
          // are the values sent: checked again if they changed during the
          // check, and after three tries, the last ones checked.
          for (let attempt = 0; ; attempt++) {
            const snapshot = get().values;
            const isValid = await get().validateForm();
            if (!isValid) {
              const errors: Record<string, string> = {};
              for (const [key, message] of Object.entries(get().errors)) {
                if (message) writeOwn(errors, key, message);
              }
              onError?.(errors);
              return;
            }
            checked = snapshot;
            if (get().values === snapshot || attempt === 2) break;
          }
        }

        if (onSubmit) {
          await onSubmit(collectSubmittableValues(checked ?? get().values));
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        set({ submitError: message });
        onError?.({ _form: message });
        throw error;
      } finally {
        set({ isSubmitting: false });
      }
    };

    /** Validate every template field of every item of a container. */
    const validateItems = async (container: CompiledField): Promise<boolean> => {
      const { values } = get();
      clearItemErrors(container, new Set(itemPathsOf(container, values)));
      const results = await Promise.all(
        itemsOf(valueAt(container, values)).flatMap((_, index) =>
          container.items!.map((item) => validateItemField(container, index, item))
        )
      );
      return results.every(Boolean);
    };

    /**
     * For a repeater given a new value: whether an item path's field holds
     * what it held. A row's edit is the whole list's new value, so the
     * server's error on every other row was dropped with it.
     */
    const sameItemValue = (key: string, next: unknown) => {
      const container = compiled.get(key);
      if (!container?.items) return undefined;
      const before = itemsOf(valueAt(container, get().values));
      const after = itemsOf(next);
      return (path: string) => {
        const at = resolveItemPath(path);
        const was = at?.container === container ? before[at.index] : undefined;
        const is = at && after[at.index];
        return !!at && !!was && !!is && sameValue(was[at.item.key], is[at.item.key]);
      };
    };

    // Once `get` reads this store.
    if (recheck.length) void Promise.resolve().then(() => recheck.forEach((key) => void get().validateField(key)));

    return {
      ...initialState,

      setValue: (fieldKey: string, value: unknown) => {
        const key = resolveRef(fieldKey);
        if (compiled.get(key)?.isInput === false) {
          // UI state — a wizard's step, the open tab — not data: changing
          // it marked the form dirty and told `onChange` about keys like
          // `{ signup: 2 }`. It is kept in the values for the component to
          // read, and left out of the submit.
          set((state) => ({ values: derive(setIn(state.values, pathOf(key), value)) }));
          return;
        }
        const cleared = dropManualErrors(key, sameItemValue(key, value));
        if (Object.keys(cleared).length) writeErrors(cleared);
        set((state) => {
          const values = derive(setIn(state.values, pathOf(key), value));
          const newDirty = { ...state.dirty, [key]: isChanged(key, values) };
          return {
            values,
            dirty: newDirty,
            isDirty: Object.values(newDirty).some(Boolean),
          };
        });

        notifyChange(get().values);

        if (schema.settings?.validateOnChange) {
          get().validateField(key);
        }
      },

      setValues: (values: Record<string, unknown>) => {
        for (const [ref, value] of Object.entries(values)) {
          const cleared = dropManualErrors(resolveRef(ref), sameItemValue(resolveRef(ref), value));
          if (Object.keys(cleared).length) writeErrors(cleared);
        }
        set((state) => {
          let newValues = state.values;
          const newDirty = { ...state.dirty };

          for (const [ref, value] of Object.entries(values)) {
            newValues = setIn(newValues, pathOf(resolveRef(ref)), value);
          }
          newValues = derive(newValues);
          for (const ref of Object.keys(values)) {
            const key = resolveRef(ref);
            if (compiled.get(key)?.isInput === false) continue;
            writeOwn(newDirty, key, isChanged(key, newValues));
          }

          return {
            values: newValues,
            dirty: newDirty,
            isDirty: Object.values(newDirty).some(Boolean),
          };
        });

        notifyChange(get().values);
      },

      setError: (fieldKey: string, error: string | undefined) => {
        get().setErrors({ [fieldKey]: error });
      },

      setErrors: (errors: Record<string, string | undefined>) => {
        const resolved: Record<string, string | undefined> = {};
        for (const [ref, error] of Object.entries(errors)) {
          const key = resolveRef(ref);
          if (error) manualErrors.set(key, error);
          else manualErrors.delete(key);
          writeOwn(resolved, key, error);
        }
        writeErrors(resolved);
        // An error set on purpose is meant to be seen: a field shows its
        // error once touched or after a submit attempt, so one set before
        // either — errors loaded with a record — stayed hidden.
        const shown = Object.keys(resolved).filter((key) => resolved[key]);
        if (shown.length) {
          set((state) => {
            const touched = { ...state.touched };
            for (const key of shown) writeOwn(touched, key, true);
            return { touched };
          });
        }
      },

      setTouched: (fieldKey: string, touched = true) => {
        const key = resolveRef(fieldKey);
        set((state) => ({ touched: { ...state.touched, [key]: touched } }));

        if (touched && schema.settings?.validateOnBlur !== false) {
          get().validateField(key);
        }
      },

      getPartialValues: () => collectPartialValues(get().values),
      conditionValues: () => conditionValuesOf(get().values),

      visibleErrorCount: () => {
        const { errors, values } = get();
        let count = 0;
        for (const [key, error] of Object.entries(errors)) {
          if (!error) continue;
          const entry = compiled.get(key);
          const item = entry ? undefined : resolveItemPath(key);
          const record = item && itemsOf(valueAt(item.container, values))[item.index];
          // A field on screen, or a field of an item that is: an error on a
          // hidden field, or on a key no field holds, has nothing to show.
          if (
            entry
              ? anyVisible(entry, values)
              : !!item && isRecord(record) && isVisible(item.container, values) && itemFieldVisible(item.container, item.item, itemScope(item.container, values, record))
          ) {
            count += 1;
          }
        }
        return count;
      },

      reset: (values?: Record<string, unknown>) => {
        // Only a plain object is a set of values: `onClick={reset}` hands
        // over a click event, which is not a record to load.
        const proto = values ? Object.getPrototypeOf(values) : undefined;
        if (values && (proto === Object.prototype || proto === null)) baseline = values;
        manualErrors.clear();
        // A check still running is for values that are gone: its result
        // must not land on the fresh form.
        for (const [key, run] of validationRuns) validationRuns.set(key, run + 1);
        const state = startingState(baseline);
        pristine = state.values;
        set(state);
        notifyChange(get().values);
      },

      clearErrors: () => {
        manualErrors.clear();
        const errors: Record<string, string | undefined> = {};
        for (const key of Object.keys(get().errors)) writeOwn(errors, key, undefined);
        set({ errors, isValid: true });
      },

      validateField: async (fieldKey: string) => {
        const key = resolveRef(fieldKey);
        const entry = compiled.get(key);
        // Async validators can finish out of order: a slow "username
        // taken" for what was typed first landed after the quick
        // "available" for what was typed next, and its error stayed. Only
        // the latest check of a field writes its result.
        const run = (validationRuns.get(key) ?? 0) + 1;
        validationRuns.set(key, run);

        if (!entry) {
          const target = resolveItemPath(key);
          return target ? validateItemField(target.container, target.index, target.item) : true;
        }

        // Non-inputs are trivially valid.
        if (!entry.isInput) return true;

        const { values } = get();

        // A hidden field must never block submission — nor, for a
        // repeater, any of its items. Nor a disabled one.
        const checked = [entry, ...(entry.twins ?? [])].flatMap((each) => {
          if (!isVisible(each, values)) return [];
          const scoped = overlaySections(conditionValuesOf(values), each.scope.path);
          const rules = activeRules(each, scoped, each.scope.resolveRef);
          return rules ? [{ each, rules, scoped }] : [];
        });
        if (!checked.length) {
          writeErrors({ [key]: undefined });
          if (entry.items) clearItemErrors(entry);
          return true;
        }

        let error: string | undefined;
        for (const { each, rules, scoped } of checked) {
          error = await runRules(valueAt(entry, values), rules, scoped, msg, each, today());
          if (error) break;
        }
        if (validationRuns.get(key) !== run) return !readOwn(get().errors, key);
        error ??= manualErrors.get(key);
        writeErrors({ [key]: error });

        if (!entry.items?.length) return !error;
        const itemsValid = await validateItems(entry);
        return !error && itemsValid;
      },

      validateForm: async () => {
        set({ isValidating: true });
        try {
          const results = await Promise.all(
            Array.from(compiled.values())
              // A field with conditions may be required by one, or hidden.
              .filter(
                (entry) =>
                  entry.isInput &&
                  (entry.rules.length > 0 ||
                    entry.items?.length ||
                    entry.field.conditions?.length ||
                    entry.twins ||
                    manualErrors.has(entry.key))
              )
              .map(async (entry) => ({
                key: entry.key,
                valid: await get().validateField(entry.key),
              }))
          );

          const isValid = results.every((r) => r.valid);
          set({ isValid });
          return isValid;
        } finally {
          // Even when a check throws: a submit button that waits on
          // `isValidating` stayed disabled for good.
          set({ isValidating: false });
        }
      },

      remapItems: (containerKey: string, order: number[]) => {
        const container = compiled.get(resolveRef(containerKey));
        if (!container?.items) return;

        set((state) => {
          const errors = { ...state.errors };
          const touched = { ...state.touched };
          // Clear every item slot of this container, then refill from the
          // previous positions.
          for (const key of [...Object.keys(errors), ...Object.keys(touched)]) {
            if (resolveItemPath(key)?.container === container) {
              delete errors[key];
              delete touched[key];
            }
          }
          order.forEach((from, to) => {
            if (from < 0) return;
            for (const item of container.items!) {
              const source = itemFieldPath(container.key, from, item.key);
              const target = itemFieldPath(container.key, to, item.key);
              if (readOwn(state.errors, source) !== undefined) writeOwn(errors, target, state.errors[source]);
              if (readOwn(state.touched, source) !== undefined) writeOwn(touched, target, state.touched[source]);
            }
          });
          return { errors, touched, isValid: Object.values(errors).every((e) => !e) };
        });
      },

      registerSection: (containerKey: string, fields: FieldDefinition[]) => {
        const container = compiled.get(resolveRef(containerKey));
        if (!container?.sectionKeys || !isFieldList(fields)) return;

        // Replace whatever the section held before: a URL edited in the
        // designer, or a schema that changed on the server.
        const dropped = dropSection(compiled, container);
        compileSection(compiled, container, fields, registry);
        registeredSections.set(container.key, fields);
        containers = listContainers();

        // Seed the values the section's fields need, leaving any already
        // there (from initialValues, or typed before a reload) untouched.
        // This is initialisation, not an edit: nothing turns dirty and
        // onChange is not called.
        const state = get();
        let values = state.values;
        const seed = (keys: readonly string[]) => {
          for (const key of keys) {
            const entry = compiled.get(key);
            if (!entry?.isInput) continue;
            if (valueAt(entry, values) === undefined) {
              values = setIn(values, entry.path, defaultValueOf(entry, registry));
            }
            if (entry.sectionKeys) seed(entry.sectionKeys);
          }
        };
        if (!isRecord(valueAt(container, values))) values = setIn(values, container.path, {});
        seed(container.sectionKeys);
        planDerivations();
        values = derive(values);

        // An error left on a field the section no longer has would keep the
        // form invalid with nothing on screen to fix.
        const errors = { ...state.errors };
        let staleErrors = false;
        for (const key of dropped) {
          if (!compiled.has(key) && errors[key]) {
            writeOwn(errors, key, undefined);
            staleErrors = true;
          }
        }

        if (values !== state.values || staleErrors) {
          set({
            values,
            ...(staleErrors
              ? { errors, isValid: Object.values(errors).every((e) => !e) }
              : {}),
          });
        }
      },

      submit: () => {
        // One submit at a time. A second press of Enter or a double click
        // while `onSubmit` was still running ran it again — a duplicate
        // order or payment. A submit while one is in flight shares its
        // outcome instead.
        if (inFlight) return inFlight;
        inFlight = runSubmit().finally(() => {
          inFlight = null;
        });
        return inFlight;
      },
    };
  };
  /** The submit currently running, which a second submit joins. */
  let inFlight: Promise<void> | null = null;
  return { init, outsideErrors: manualErrors as ReadonlyMap<string, string>, submitting: () => inFlight };
}

/** Each store's errors from outside, for a store rebuilt from it (`from`). */
export const outsideErrorsOf = new WeakMap<object, ReadonlyMap<string, string>>();

/** Each store's running submit, for a store rebuilt from it (`from`). */
export const submitsOf = new WeakMap<object, () => Promise<void> | null>();
