/**
 * Conditional Logic Engine
 * Evaluates field conditions and applies show/hide, enable/disable, setValue, setProps actions
 */

import type { 
  ConditionalRule, 
  ConditionalWhen, 
  ConditionalOperator, 
  ConditionalAction,
  FieldProps 
} from '../types/schema';
import { testPattern } from '../utils/safePattern';
import { parseLocalDate, parseLocalDateTime, todayLocal } from '../utils/date';

/**
 * Result of condition evaluation
 */
export interface ConditionResult {
  visible: boolean;
  disabled: boolean;
  propsOverride?: Partial<FieldProps>;
  valueOverride?: unknown;
}

/**
 * Equality across the types a condition meets in practice.
 *
 * The designer's condition editor stores the compared value as text, while
 * fields hold typed values: a checkbox holds `true`, a numeric option `1`.
 * Strict `===` meant "Agree equals true" never matched a ticked box, and
 * "Quantity equals 1" never matched a numeric option. A boolean matches
 * `'true'`/`'false'`, and a number matches the same number written as text.
 */
export function looseEquals(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || a === undefined || b === null || b === undefined) return false;
  if (typeof a === 'boolean' || typeof b === 'boolean') {
    return String(a).toLowerCase() === String(b).toLowerCase();
  }
  if (typeof a === 'number' || typeof b === 'number') {
    const x = Number(a);
    const y = Number(b);
    return String(a).trim() !== '' && String(b).trim() !== '' && !Number.isNaN(x) && x === y;
  }
  return false;
}

/**
 * Evaluate a single operator comparison
 */
function evaluateOperator(
  fieldValue: unknown,
  operator: ConditionalOperator,
  compareValue: unknown
): boolean {
  switch (operator) {
    case 'equals':
      return looseEquals(fieldValue, compareValue);

    case 'notEquals':
      return !looseEquals(fieldValue, compareValue);

    case 'contains':
      if (typeof fieldValue === 'string') {
        return fieldValue.includes(String(compareValue));
      }
      if (Array.isArray(fieldValue)) {
        return fieldValue.some((item) => looseEquals(item, compareValue));
      }
      return false;

    case 'notContains':
      if (typeof fieldValue === 'string') {
        return !fieldValue.includes(String(compareValue));
      }
      if (Array.isArray(fieldValue)) {
        return !fieldValue.some((item) => looseEquals(item, compareValue));
      }
      return true;

    case 'startsWith':
      if (typeof fieldValue === 'string') {
        return fieldValue.startsWith(String(compareValue));
      }
      return false;

    case 'endsWith':
      if (typeof fieldValue === 'string') {
        return fieldValue.endsWith(String(compareValue));
      }
      return false;

    case 'greaterThan':
    case 'gt': {
      const pair = comparable(fieldValue, compareValue);
      return pair !== null && pair[0] > pair[1];
    }

    case 'lessThan':
    case 'lt': {
      const pair = comparable(fieldValue, compareValue);
      return pair !== null && pair[0] < pair[1];
    }

    case 'greaterThanOrEquals':
    case 'gte': {
      const pair = comparable(fieldValue, compareValue);
      return pair !== null && pair[0] >= pair[1];
    }

    case 'lessThanOrEquals':
    case 'lte': {
      const pair = comparable(fieldValue, compareValue);
      return pair !== null && pair[0] <= pair[1];
    }

    case 'isEmpty':
      return isEmptyValue(fieldValue);

    case 'isNotEmpty':
      return !isEmptyValue(fieldValue);

    case 'matches':
      // Evaluated for every field on every keystroke: a pattern that could
      // backtrack exponentially (or an invalid one) never matches.
      if (typeof fieldValue === 'string' && compareValue) {
        return testPattern(String(compareValue), fieldValue) === true;
      }
      return false;

    default:
      return false;
  }
}

/**
 * Whether a value is empty: nothing, text of only spaces, a list of only blank
 * values, or a record whose parts are all empty — a date range with neither end
 * chosen. `false` is a value (the No of a Yes/No question); test a tick box
 * with `equals`. A list holding a record, even a blank row, is not empty here,
 * though `required` reads a list of blank rows as blank.
 */
export function isEmptyValue(value: unknown): boolean {
  // Spaces alone are empty, as they are for `required` and a table's totals.
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) return true;
  // A list of nothing but blank values (`['  ']`, `['', null]`) is empty. A
  // list holding a record isn't, even a blank row: a repeater showing its
  // starter row has an entry. `required` reads blank rows as blank; this doesn't.
  if (Array.isArray(value)) return value.every((item) => item === undefined || item === null || (typeof item === 'string' && item.trim() === ''));
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return false;
    return Object.values(value as Record<string, unknown>).every(isEmptyValue);
  }
  return false;
}

/** A date or date-time as stored, or `'today'`, as a time to compare. */
function timeOf(value: unknown): number | null {
  const text = value === 'today' ? todayLocal() : value;
  const date = parseLocalDateTime(text) ?? parseLocalDate(text);
  return date ? date.getTime() : null;
}

/**
 * Two sides of an ordering comparison as numbers, or `null` when there is no
 * answer. Dates compare as dates: `Number('2026-06-01')` is NaN, so "after
 * this date" never matched. An empty side compares as nothing: `Number('')`
 * is 0, so an empty quantity was "less than 5".
 */
function comparable(fieldValue: unknown, compareValue: unknown): [number, number] | null {
  if (isEmptyValue(fieldValue) || isEmptyValue(compareValue)) return null;
  const left = timeOf(fieldValue);
  const right = left === null ? null : timeOf(compareValue);
  if (left !== null && right !== null) return [left, right];
  const a = Number(fieldValue);
  const b = Number(compareValue);
  return Number.isNaN(a) || Number.isNaN(b) ? null : [a, b];
}

/**
 * Resolves a schema's reference to a field — which may be an `id` or a
 * `name` — to the key its value is stored under.
 */
export type RefResolver = (ref: string) => string;

/**
 * Whether a rule names a field to test.
 *
 * The builder creates a condition row before the author has picked a field, so
 * a half-written rule sits in the schema with `when.field: ''`. That used to
 * read `values['']` — `undefined` — and `undefined !== 'x'` made `notEquals`
 * fire, hiding or disabling the field the moment the row was added. An
 * unfinished rule should do nothing at all, not something arbitrary.
 */
function isConfigured(when: ConditionalWhen | undefined): boolean {
  return typeof when?.field === 'string' && when.field.trim().length > 0;
}

/**
 * Evaluate a condition expression.
 *
 * Precedence is `(base AND all(and)) OR any(or)`: the `and` group tightens the
 * base condition, and the `or` group offers alternatives to the whole thing.
 * A failing `and` used to return before `or` was consulted, so with
 * base true, and [false], or [true] the rule read "true" and did "false".
 */
function evaluateWhen(
  when: ConditionalWhen,
  values: Record<string, unknown>,
  resolveRef?: RefResolver
): boolean {
  const key = resolveRef ? resolveRef(when.field) : when.field;
  const fieldValue = values[key];
  const baseResult = evaluateOperator(fieldValue, when.operator, when.value);

  // Unfinished nested rows are ignored rather than evaluated, so an AND group
  // is not failed by a row the author has not filled in yet.
  const nestedAnd = when.and?.filter(isConfigured) ?? [];
  const nestedOr = when.or?.filter(isConfigured) ?? [];

  const all = baseResult && nestedAnd.every((condition) => evaluateWhen(condition, values, resolveRef));
  return all || nestedOr.some((condition) => evaluateWhen(condition, values, resolveRef));
}

/**
 * Apply an action and return the resulting state changes
 */
function applyAction(
  action: ConditionalAction,
  currentResult: ConditionResult
): ConditionResult {
  const result = { ...currentResult };

  switch (action.action) {
    case 'show':
      result.visible = true;
      break;

    case 'hide':
      result.visible = false;
      break;

    case 'enable':
      result.disabled = false;
      break;

    case 'disable':
      result.disabled = true;
      break;

    case 'setValue':
      result.valueOverride = action.value;
      break;

    case 'setProps':
      result.propsOverride = {
        ...result.propsOverride,
        ...action.props,
      };
      break;
  }

  return result;
}

/**
 * Whether a rule is "show/enable this field when…" with nothing said about
 * the other case — which means "and otherwise not".
 */
const impliesInverse = (rule: OwnRule, action: 'show' | 'enable') =>
  rule.then?.action === action && !rule.else;

/** A rule as it acts on the field it is on: the branches that name no other field. */
interface OwnRule {
  when: ConditionalWhen;
  then?: ConditionalAction;
  else?: ConditionalAction;
}

/**
 * A branch with a `target` acts on that field, not this one. `migrateSchema`
 * moves such a branch onto its target, which leaves a branch here only when
 * its target names no field — and that acts on nothing.
 */
const ownBranch = (action: ConditionalAction | undefined) =>
  action && typeof action === 'object' && !action.target ? action : undefined;

/**
 * Evaluate all conditions for a field and return the combined result.
 *
 * Rules apply in order and a later rule wins. A `show` or `enable` rule with
 * no `else` also means "and otherwise not": the field starts hidden (or
 * disabled) and the rule reveals it. The designer writes exactly that — a
 * `then` and no `else` — and `show` used to set visibility to the value it
 * already had, so "Show Team size when plan is team" hid nothing. Several
 * such rules are alternatives: any one that holds shows the field. A `hide`
 * or `disable` rule leaves the field shown and enabled while unmet, which is
 * its inverse already, and an explicit `else` always decides for itself.
 */
export function evaluateFieldConditions(
  conditions: ConditionalRule[] | undefined,
  values: Record<string, unknown>,
  resolveRef?: RefResolver,
  /**
   * Where the field starts before any rule applies. A field disabled in its
   * props starts disabled, so an `enable` rule can still enable it.
   */
  initial: { disabled?: boolean } = {}
): ConditionResult {
  // Neither branch runs for a rule that names no field — see `isConfigured` —
  // or that says nothing to do to this one.
  const rules: OwnRule[] = [];
  for (const rule of conditions ?? []) {
    if (!isConfigured(rule?.when)) continue;
    const own = { when: rule.when, then: ownBranch(rule.then), else: ownBranch(rule.else) };
    if (own.then || own.else) rules.push(own);
  }

  let result: ConditionResult = {
    visible: !rules.some((rule) => impliesInverse(rule, 'show')),
    disabled: Boolean(initial.disabled) || rules.some((rule) => impliesInverse(rule, 'enable')),
  };

  for (const rule of rules) {
    const conditionMet = evaluateWhen(rule.when, values, resolveRef);

    if (conditionMet) {
      if (rule.then) result = applyAction(rule.then, result);
    } else if (rule.else) {
      result = applyAction(rule.else, result);
    }
  }

  return result;
}

/**
 * Check if a field should be visible based on its conditions
 */
export function isFieldVisible(
  conditions: ConditionalRule[] | undefined,
  values: Record<string, unknown>
): boolean {
  return evaluateFieldConditions(conditions, values).visible;
}

/**
 * Check if a field should be disabled based on its conditions
 */
export function isFieldDisabled(
  conditions: ConditionalRule[] | undefined,
  values: Record<string, unknown>
): boolean {
  return evaluateFieldConditions(conditions, values).disabled;
}

/**
 * Get dynamic props based on conditions
 */
export function getConditionalProps(
  conditions: ConditionalRule[] | undefined,
  values: Record<string, unknown>
): Partial<FieldProps> | undefined {
  return evaluateFieldConditions(conditions, values).propsOverride;
}

/**
 * Get conditional value override
 */
export function getConditionalValue(
  conditions: ConditionalRule[] | undefined,
  values: Record<string, unknown>
): unknown | undefined {
  return evaluateFieldConditions(conditions, values).valueOverride;
}

