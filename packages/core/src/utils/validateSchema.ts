import type { ConditionalWhen, FieldDefinition } from '../types/schema';
import { componentRegistry } from '../registry';
import { getFieldKey } from './fieldKey';
import { findComputedCycles, type ComputedNode } from '../store/derivedValues';
import { describePatternProblem, isPatternFlags, patternProblem } from './safePattern';

/**
 * Checking schema JSON before it is trusted.
 *
 * A schema arrives from a database, an API or another user, and nothing
 * checked it: two fields sharing a name silently merged into one value (the
 * first one's `required` lost), a misspelt rule type (`"requird"`) validated
 * nothing, a field named `constructor` corrupted the form's state, and a
 * missing `fields` array crashed the renderer. These surfaced far from their
 * cause. `validateSchema` reports them where they are.
 */

export type SchemaIssueCode =
  | 'not-an-object'
  | 'missing-fields'
  | 'field-shape'
  | 'too-deep'
  | 'duplicate-id'
  | 'duplicate-key'
  | 'reserved-key'
  | 'unknown-type'
  | 'unknown-rule'
  | 'unknown-operator'
  | 'unknown-action'
  | 'unknown-reference'
  | 'computed-cycle'
  | 'unsafe-pattern'
  | 'expression-syntax'
  | 'expression-xor'
  | 'expression-function'
  | 'expression-arguments'
  | 'expression-name';

export interface SchemaIssue {
  /** Where in the schema, e.g. `fields[2].children[0].validation[1]`. */
  path: string;
  code: SchemaIssueCode;
  /**
   * `error`: the form will misbehave — a value lost, a rule that never runs.
   * `warning`: probably a mistake, but the form still works as written.
   */
  severity: 'error' | 'warning';
  message: string;
}

export interface SchemaValidation {
  /** No issue is an error. */
  valid: boolean;
  issues: SchemaIssue[];
}

export interface ValidateSchemaOptions {
  /** Types to accept; defaults to the global registry. */
  registry?: { get(type: string): { ownsChildValues?: boolean } | undefined; has(type: string): boolean };
  /**
   * Checks the schema's expressions, which core can't read: pass
   * `schemaExpressionIssues` from `@kraftwizard/expressions/checks`.
   */
  expressions?: (schema: unknown) => SchemaIssue[];
}

/** Deeper than any real form, and shallow enough to never overflow the stack. */
const MAX_DEPTH = 64;

/** Rule types with built-in behaviour. Exported for the JSON Schema's tests. */
export const RULE_TYPES = new Set([
  'required', 'minLength', 'maxLength', 'min', 'max', 'pattern', 'email', 'url', 'phone', 'minDate', 'maxDate',
]);

/** Condition operators. Exported for the JSON Schema's tests. */
export const OPERATORS = new Set([
  'equals', 'notEquals', 'contains', 'notContains', 'startsWith', 'endsWith', 'gt', 'gte', 'lt', 'lte',
  'isEmpty', 'isNotEmpty', 'matches', 'greaterThan', 'lessThan', 'greaterThanOrEquals', 'lessThanOrEquals',
]);

/** Condition actions. Exported for the JSON Schema's tests. */
export const ACTIONS = new Set(['show', 'hide', 'enable', 'disable', 'setValue', 'setProps']);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A key that would land on, or replace, an object built-in. */
const isReservedKey = (key: string) => key === '__proto__' || key in Object.prototype;

/**
 * Check a schema's structure and references. Never throws.
 *
 * ```ts
 * const { valid, issues } = validateSchema(json);
 * if (!valid) console.error(issues);
 * ```
 */
export function validateSchema(schema: unknown, options: ValidateSchemaOptions = {}): SchemaValidation {
  const registry = options.registry ?? componentRegistry;
  const issues: SchemaIssue[] = [];
  const report = (path: string, code: SchemaIssueCode, severity: SchemaIssue['severity'], message: string) =>
    issues.push({ path, code, severity, message });

  if (!isObject(schema)) {
    report('', 'not-an-object', 'error', 'A schema is an object with a `fields` array.');
    return { valid: false, issues };
  }
  if (!Array.isArray(schema.fields)) {
    report('fields', 'missing-fields', 'error', 'There is no `fields` array.');
    return { valid: false, issues };
  }

  // Every way a condition may name a field, across the whole tree.
  const refs = new Set<string>();
  const ids = new Map<string, string>();
  const sound: Array<{ field: FieldDefinition; path: string }> = [];

  const walk = (list: unknown[], base: string, depth: number) => {
    list.forEach((raw, index) => {
      const path = `${base}[${index}]`;
      if (
        !isObject(raw) ||
        typeof raw.id !== 'string' ||
        typeof raw.type !== 'string' ||
        (raw.name !== undefined && typeof raw.name !== 'string') ||
        (raw.props !== undefined && !isObject(raw.props)) ||
        (raw.children !== undefined && !Array.isArray(raw.children)) ||
        (raw.conditions !== undefined && !Array.isArray(raw.conditions)) ||
        (raw.validation !== undefined && !Array.isArray(raw.validation))
      ) {
        report(
          path,
          'field-shape',
          'error',
          'A field needs a string `id` and `type`; `name` is a string, `props` an object, and `children`, `conditions` and `validation` are arrays.'
        );
        return;
      }
      const field = raw as unknown as FieldDefinition;
      sound.push({ field, path });
      refs.add(field.id);
      if (field.name !== undefined) refs.add(field.name);

      const seen = ids.get(field.id);
      if (seen !== undefined) {
        report(`${path}.id`, 'duplicate-id', 'error', `The id "${field.id}" is also used at ${seen}.`);
      } else {
        ids.set(field.id, path);
      }
      for (const key of new Set([field.id, field.name].filter((k): k is string => typeof k === 'string'))) {
        if (isReservedKey(key)) {
          report(path, 'reserved-key', 'error', `"${key}" is a built-in object property and cannot name a field.`);
        }
      }
      if (!registry.has(field.type)) {
        report(`${path}.type`, 'unknown-type', 'warning', `No field type "${field.type}" is registered.`);
      }

      if (field.children?.length) {
        if (depth >= MAX_DEPTH) {
          report(`${path}.children`, 'too-deep', 'error', `Fields are nested more than ${MAX_DEPTH} deep.`);
        } else {
          walk(field.children, `${path}.children`, depth + 1);
        }
      }
    });
  };
  walk(schema.fields, 'fields', 0);

  for (const { field, path } of sound) {
    (field.validation ?? []).forEach((rule, i) => {
      if (isObject(rule) && rule.type === 'pattern' && typeof rule.value === 'string' && rule.value) {
        checkPattern(rule.value, `${path}.validation[${i}].value`, report);
        if (rule.flags !== undefined && !(typeof rule.flags === 'string' && isPatternFlags(rule.flags))) {
          report(
            `${path}.validation[${i}].flags`,
            'unsafe-pattern',
            'warning',
            'Pattern flags may be i, m, s and u, each once. The pattern is not used.'
          );
        }
      }
      const known = isObject(rule) && (RULE_TYPES.has(String(rule.type)) || typeof rule.validator === 'string');
      if (!known) {
        const type = isObject(rule) ? String(rule.type) : String(rule);
        report(
          `${path}.validation[${i}]`,
          'unknown-rule',
          'warning',
          `No rule type "${type}" exists and no \`validator\` is named, so the rule checks nothing.`
        );
      }
    });

    (field.conditions ?? []).forEach((rule, i) => {
      const at = `${path}.conditions[${i}]`;
      if (!isObject(rule) || !isObject(rule.when) || !isObject(rule.then)) {
        report(at, 'field-shape', 'error', 'A condition has a `when` and a `then`.');
        return;
      }
      const checkWhen = (when: ConditionalWhen, whenPath: string) => {
        if (!OPERATORS.has(String(when.operator))) {
          report(`${whenPath}.operator`, 'unknown-operator', 'error', `No operator "${String(when.operator)}" exists.`);
        }
        if (when.operator === 'matches' && when.value !== undefined && when.value !== '') {
          checkPattern(String(when.value), `${whenPath}.value`, report);
        }
        if (typeof when.field === 'string' && when.field.trim() && !refs.has(when.field)) {
          report(`${whenPath}.field`, 'unknown-reference', 'warning', `No field has the id or name "${when.field}".`);
        }
        when.and?.forEach((nested, j) => isObject(nested) && checkWhen(nested, `${whenPath}.and[${j}]`));
        when.or?.forEach((nested, j) => isObject(nested) && checkWhen(nested, `${whenPath}.or[${j}]`));
      };
      checkWhen(rule.when as unknown as ConditionalWhen, `${at}.when`);
      for (const branch of ['then', 'else'] as const) {
        const action = rule[branch];
        if (isObject(action) && !ACTIONS.has(String(action.action))) {
          report(`${at}.${branch}.action`, 'unknown-action', 'error', `No action "${String(action.action)}" exists.`);
        }
        if (isObject(action) && typeof action.target === 'string' && !refs.has(action.target)) {
          report(
            `${at}.${branch}.target`,
            'unknown-reference',
            'warning',
            `No field has the id or name "${action.target}", so this does nothing.`
          );
        }
      }
    });
  }

  checkKeys(schema.fields as FieldDefinition[], 'fields', registry, report, 0);
  checkComputedCycles(schema.fields as FieldDefinition[], registry, report);

  if (options.expressions) issues.push(...options.expressions(schema));
  return { valid: !issues.some((issue) => issue.severity === 'error'), issues };
}

/**
 * Two value fields in one key space would share one value: the form keeps
 * the last field's rules and drops the first's. A repeater's item fields are
 * a key space of their own.
 */
/**
 * A pattern that is not used: invalid, or able to backtrack exponentially
 * (see safePattern). A warning, not an error — the rest of the form works,
 * and an error would make the designer refuse the form or set its draft aside.
 */
function checkPattern(
  source: string,
  path: string,
  report: (path: string, code: SchemaIssueCode, severity: SchemaIssue['severity'], message: string) => void
) {
  const problem = patternProblem(source);
  if (problem) report(path, 'unsafe-pattern', 'warning', `${describePatternProblem(problem)} The pattern is not used.`);
}

function checkKeys(
  fields: FieldDefinition[],
  base: string,
  registry: NonNullable<ValidateSchemaOptions['registry']>,
  report: (path: string, code: SchemaIssueCode, severity: SchemaIssue['severity'], message: string) => void,
  depth: number
) {
  const keys = new Map<string, string>();
  const visit = (list: FieldDefinition[], listPath: string, level: number) => {
    list.forEach((field, index) => {
      if (!isObject(field) || typeof field.id !== 'string' || typeof field.type !== 'string') return;
      const path = `${listPath}[${index}]`;
      const descriptor = registry.get(field.type) as { isInput?: boolean; ownsChildValues?: boolean } | undefined;
      if (descriptor?.isInput !== false) {
        const key = getFieldKey(field);
        const seen = keys.get(key);
        if (seen !== undefined) {
          report(
            `${path}.${field.name !== undefined ? 'name' : 'id'}`,
            'duplicate-key',
            'error',
            `"${key}" is also the key of the field at ${seen}; both would share one value.`
          );
        } else {
          keys.set(key, path);
        }
      }
      if (!Array.isArray(field.children) || !field.children.length || level >= MAX_DEPTH) return;
      if (descriptor?.ownsChildValues) checkKeys(field.children, `${path}.children`, registry, report, level + 1);
      else visit(field.children, `${path}.children`, level + 1);
    });
  };
  visit(fields, base, depth);
}

/** Computed fields whose declared dependencies loop are never computed. */
function checkComputedCycles(
  fields: FieldDefinition[],
  registry: NonNullable<ValidateSchemaOptions['registry']>,
  report: (path: string, code: SchemaIssueCode, severity: SchemaIssue['severity'], message: string) => void
) {
  // Built in the same depth-limited walk: a hostile tree must not overflow
  // the stack here either.
  const refToKey = new Map<string, string>();
  const resolveRef = (ref: string) => refToKey.get(ref) ?? ref;
  const nodes: ComputedNode[] = [];
  const collect = (list: FieldDefinition[], scope: object, level: number) => {
    for (const field of list) {
      if (!isObject(field) || typeof field.id !== 'string') continue;
      const key = getFieldKey(field);
      if (!refToKey.has(field.id)) refToKey.set(field.id, key);
      refToKey.set(key, key);
      if (field.computed) nodes.push({ key, field, resolveRef, scope });
      if (!Array.isArray(field.children) || level >= MAX_DEPTH) continue;
      collect(field.children, registry.get(field.type)?.ownsChildValues ? field : scope, level + 1);
    }
  };
  collect(fields, fields, 0);
  for (const cycle of findComputedCycles(nodes)) {
    report(
      cycle[0],
      'computed-cycle',
      'error',
      `Computed fields depend on each other in a cycle: ${[...cycle, cycle[0]].join(' → ')}.`
    );
  }
}
