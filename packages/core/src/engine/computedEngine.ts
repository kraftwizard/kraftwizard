import { isRecord, readOwn } from '../utils/valuePath';
import { shared } from '../utils/singleton';
import { getFieldKey } from '../utils/fieldKey';
import type { FieldDefinition } from '../types/schema';

/**
 * Computed Fields Engine
 * Calculates field values based on expressions and dependencies
 */

/**
 * Expression context for computed fields
 */
export interface ComputedContext {
  values: Record<string, unknown>;
  field: {
    /** The key the field's value is kept under, which `self` reads. */
    id: string;
    type: string;
  };
  /** Resolves a field's `id` or `name` to its key, for `$()`. */
  resolveRef?: (ref: string) => string;
  /** The form reads a top-level `|` as a pipe (`settings.expressionPipes`). */
  pipes?: boolean;
}

/**
 * Computed field configuration
 */
export interface ComputedFieldConfig {
  /** Expression to evaluate (can be a formula string or function) */
  expression: string | ((context: ComputedContext) => unknown);
  /** Field IDs this computed field depends on */
  dependencies: string[];
  /** How to handle errors; see `ComputedSpec.onError`. */
  onError?: 'default' | 'throw' | 'null';
  /** Value if computation fails; `null` when not given. */
  defaultValue?: unknown;
}

/**
 * Signature of an expression evaluator.
 *
 * Supplied by `@kraftwizard/expressions`, or by any other implementation the
 * host prefers.
 */
export type ExpressionEvaluator = (
  expression: string,
  context: {
    values: Record<string, unknown>;
    self?: unknown;
    extras?: Record<string, unknown>;
    /** Present, and true, only when the form opts in with `settings.expressionPipes`. */
    pipes?: boolean;
  }
) => unknown;

/** The installed evaluator, shared by every copy of core on the page. */
const installed = shared('evaluator', () => ({ evaluator: null as ExpressionEvaluator | null }));

/**
 * Install the expression evaluator used by computed fields.
 *
 * ```ts
 * import { evaluateExpression } from '@kraftwizard/expressions';
 * import { setExpressionEvaluator } from '@kraftwizard/forms-core';
 * setExpressionEvaluator(evaluateExpression);
 * ```
 *
 * This is injected rather than bundled so that forms without computed fields
 * pay nothing for the parser.
 */
export function setExpressionEvaluator(evaluator: ExpressionEvaluator | null): void {
  installed.evaluator = evaluator;
}

/** Whether an evaluator has been installed. */
export function hasExpressionEvaluator(): boolean {
  return installed.evaluator !== null;
}

/**
 * Evaluate an expression string with the given context.
 *
 * This previously built a function with `new Function(...)` from a string
 * taken straight out of schema JSON — arbitrary code execution if that schema
 * came from a database, an API, or another user, and unusable under a
 * Content-Security-Policy without `unsafe-eval`. Evaluation now goes through
 * an installed evaluator; `@kraftwizard/expressions` parses to an AST and walks
 * it against an allowlist, with no path from a string to executable code.
 */
export function evaluateExpression(expression: string, context: ComputedContext): unknown {
  try {
    return runExpression(expression, context);
  } catch (error) {
    console.warn(`[KraftWizard] Error evaluating expression: ${expression}`, error);
    return undefined;
  }
}

/** `expression` evaluated, letting a failure throw; `undefined` without an evaluator. */
function runExpression(expression: string, context: ComputedContext): unknown {
  const expressionEvaluator = installed.evaluator;
  if (!expressionEvaluator) {
    console.warn(
      '[KraftWizard] A computed field needs an expression evaluator. Install one:\n' +
        "  import { evaluateExpression } from '@kraftwizard/expressions';\n" +
        "  import { setExpressionEvaluator } from '@kraftwizard/forms-core';\n" +
        '  setExpressionEvaluator(evaluateExpression);'
    );
    return undefined;
  }
  // The evaluator brings its own functions; core adds only `$`. Core used
  // to pass a table of its own here, spread over the evaluator's functions
  // and over the field values: `sum(prices)` was 0 in a form and 60 in the
  // expressions package, and a field named `currency`, `count` or `today`
  // could not be read. One vocabulary now, and field names win over it.
  return expressionEvaluator(expression, {
    values: context.values,
    self: readOwn(context.values, context.field.id),
    extras: {
      // Shorthand accessor, for field names that are not valid identifiers.
      // By id or name: values are kept by key, so `$("f1")` for a field
      // named `price` read nothing. Only the values' own keys:
      // `$("constructor")` was the Object function, and `$("__proto__")`
      // Object.prototype, with all their methods.
      $: (ref: unknown) => {
        const key = String(ref);
        return readOwn(context.values, context.resolveRef ? context.resolveRef(key) : key);
      },
    },
    // Only when the form opted in, so an evaluator that predates pipes is
    // called exactly as before.
    ...(context.pipes ? { pipes: true } : {}),
  });
}

/**
 * What a field's `computed` spec gives for `values`, as the form computes it:
 * `onError` and `defaultValue` applied, `self` the field's own value. A
 * server re-checking a submission gets the value the browser showed.
 * `undefined` for a field without one, or when nothing could be computed
 * (no evaluator installed); `onError: 'throw'` throws.
 */
export function computedValue(
  field: Pick<FieldDefinition, 'id' | 'name' | 'type' | 'computed' | 'dependencies'>,
  values: Record<string, unknown>,
  resolveRef?: (ref: string) => string,
  /** The key `self` reads; the field's own by default. */
  key: string = getFieldKey(field),
  /** `pipes`: the form's `settings.expressionPipes`, so `|` reads as the form does. */
  options: { pipes?: boolean } = {}
): unknown {
  const spec = field.computed;
  if (!spec) return undefined;
  if (spec.blankWhen?.some((ref) => isBlankRef(values, ref, resolveRef))) return null;
  const result = computeFieldValue(
    {
      expression: spec.expression,
      dependencies: spec.dependencies ?? field.dependencies ?? [],
      onError: spec.onError,
      defaultValue: spec.defaultValue,
    },
    { values, field: { id: key, type: field.type }, resolveRef, pipes: options.pipes }
  );
  return spec.blankWhen && typeof result === 'number' && !Number.isFinite(result) ? null : result;
}

const isBlank = (value: unknown) => value === undefined || value === null || (typeof value === 'string' && value.trim() === '') || Number.isNaN(value);

/** Whether a field is blank, or `list.column` has no value in any row. */
function isBlankRef(values: Record<string, unknown>, ref: string, resolveRef?: (ref: string) => string): boolean {
  const key = (name: string) => readOwn(values, resolveRef ? resolveRef(name) : name);
  const dot = ref.indexOf('.');
  const list = dot > 0 ? key(ref.slice(0, dot)) : undefined;
  if (!Array.isArray(list)) return isBlank(key(ref));
  return list.every((row) => !isRecord(row) || isBlank(readOwn(row, ref.slice(dot + 1))));
}

/** Expressions whose failure has been reported, so each is reported once. */
const reportedFailures = new Set<string>();

/**
 * Compute a field value based on its configuration
 */
export function computeFieldValue(config: ComputedFieldConfig, context: ComputedContext): unknown {
  try {
    if (typeof config.expression === 'function') {
      return config.expression(context);
    }

    return runExpression(config.expression, context);
  } catch (error) {
    // The policy used to be dead code: evaluation swallowed its own errors,
    // and the field kept its last good value — which was then submitted.
    if (config.onError === 'throw') {
      throw error;
    }
    const key = String(config.expression);
    if (!reportedFailures.has(key)) {
      reportedFailures.add(key);
      console.warn(`[KraftWizard] Error evaluating expression: ${key}`, error);
    }
    if (config.onError === 'null') {
      return null;
    }
    return config.defaultValue ?? null;
  }
}
