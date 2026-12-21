/**
 * @kraftwizard/expressions
 *
 * Safe expression evaluation for KraftWizard computed fields.
 *
 * Contains no `eval` and no `Function` constructor, so forms using computed
 * fields run under a strict Content-Security-Policy without `unsafe-eval`.
 */
import type { Expression } from './ast';
import { evaluateAst, parse, ExpressionError, type EvaluateOptions } from './interpreter';
import { builtInFunctions } from './functions';

export { parse, evaluateAst, ExpressionError, expressionGrammar } from './interpreter';
export type { EvaluateOptions } from './interpreter';
export { builtInFunctions, builtInFunctionNames, functionNames, addedFunctionNames } from './functions';
import { evaluatePipeline, splitPipeline } from './pipeline';
export {
  splitPipeline,
  evaluatePipeline,
  parseTemplate,
  renderTemplate,
  templateValue,
  templateIssues,
  expressionIssues,
  expressionPaths,
  templatePaths,
  builtInPipes,
  workflowFunctions,
} from './pipeline';
export type {
  Pipe,
  PipeCall,
  Pipeline,
  PipelineOptions,
  TemplatePart,
  TemplateOptions,
  TemplateIssue,
  TemplateIssueCode,
  TemplateCheckOptions,
} from './pipeline';
// The tree `parse` returns and `evaluateAst` reads.
export type { Expression as ExpressionNode, ExpressionValue } from './ast';

export interface ExpressionContext {
  /** Form values, addressable by field name or id. */
  values?: Record<string, unknown>;
  /** The current field's own value, available as `self`. */
  self?: unknown;
  /** Extra functions or constants to expose. */
  extras?: Record<string, unknown>;
  /**
   * Read a top-level `|` as a pipe: `email | domain` is `domain(email)`.
   * Off by default, where `|` is bitwise OR as it always was — a form opts in
   * as a whole (`settings.expressionPipes` in `@kraftwizard/forms-core`), so no
   * expression changes meaning under it. With pipes on, write bitwise OR in
   * parentheses: `(a | b)`.
   */
  pipes?: boolean;
}

/**
 * Evaluate an expression against a form's values.
 *
 * Field values are exposed both as bare identifiers (`subtotal * 1.2`) and
 * under `values` (`values['line-1']`), so an expression can reference a field
 * whose name is not a valid identifier.
 */
export function evaluateExpression(
  expression: string,
  context: ExpressionContext = {}
): unknown {
  const { values = {}, self, extras = {}, pipes = false } = context;

  // A null prototype, so nothing from Object.prototype is in the scope at all;
  // the interpreter also resolves own properties only.
  const scope: Record<string, unknown> = Object.assign(
    Object.create(null) as Record<string, unknown>,
    builtInFunctions,
    values,
    extras,
    { values, self }
  );

  // A pipeline shares one budget across its parts (see evaluatePipeline).
  return pipes ? evaluatePipeline(expression, { scope }) : evaluateAst(parse(expression), { scope });
}

/**
 * Field references an expression reads, for dependency tracking.
 *
 * Walks the AST for identifiers and `values['x']` lookups rather than
 * pattern-matching the source text, so it is not fooled by identifiers
 * appearing inside string literals.
 */
export function collectDependencies(expression: string, options: { pipes?: boolean } = {}): string[] {
  const found = new Set<string>();
  let asts: Expression[];

  try {
    if (options.pipes) {
      // The value and each pipe's arguments; a pipe's name is a function.
      const { expression: value, pipes } = splitPipeline(expression);
      asts = [value, ...pipes.flatMap((pipe) => pipe.args)].map((source) => parse(source));
    } else {
      asts = [parse(expression)];
    }
  } catch {
    return [];
  }

  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    const current = node as Record<string, unknown> & { type?: string };

    if (current.type === 'Identifier') {
      const name = current.name as string;
      // A function's name is only ever a callee, which is skipped below, so
      // any other identifier is a field — even one named like a built-in:
      // `count + 1` reads a field named `count`. Skipping built-in names
      // here dropped such fields, and each function added hid more.
      if (name !== 'values' && name !== 'self') {
        found.add(name);
      }
      return;
    }

    if (current.type === 'MemberExpression') {
      const object = current.object as Record<string, unknown> | undefined;
      const property = current.property as Record<string, unknown> | undefined;
      // `values['fieldName']` / `values.fieldName`
      if (object?.type === 'Identifier' && object.name === 'values' && property) {
        if (property.type === 'Literal') found.add(String(property.value));
        else if (property.type === 'Identifier') found.add(String(property.name));
        return;
      }
      // `order.total` reads `order`: a property's name is no field.
      visit(object);
      if (current.computed) visit(property);
      return;
    }

    // A call's callee is a function name, not a dependency.
    if (current.type === 'CallExpression') {
      (current.arguments as unknown[])?.forEach(visit);
      return;
    }

    for (const value of Object.values(current)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === 'object') visit(value);
    }
  };

  asts.forEach(visit);
  return Array.from(found);
}

/**
 * Evaluate without throwing.
 *
 * A computed field with a broken expression should not take the whole form
 * down, so the caller decides what a failure means.
 */
export function tryEvaluate(
  expression: string,
  context: ExpressionContext = {},
  fallback: unknown = undefined
): { ok: true; value: unknown } | { ok: false; error: string; value: unknown } {
  try {
    return { ok: true, value: evaluateExpression(expression, context) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof ExpressionError ? error.message : String(error),
      value: fallback,
    };
  }
}

export type { EvaluateOptions as ExpressionEvaluateOptions };
