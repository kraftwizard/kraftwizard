import jsep from 'jsep';
import type * as Ast from './ast';
import type { Expression } from './ast';

/**
 * Safe expression evaluation.
 *
 * KraftWizard's computed fields previously used `new Function(...)` over a
 * string taken straight from schema JSON — arbitrary code execution if that
 * JSON came from a database, an API, or another user's form. It also made
 * forms unusable under a Content-Security-Policy without `unsafe-eval`.
 *
 * This module parses with jsep (which only *parses* — it never constructs a
 * callable) and walks the resulting AST with an explicit allowlist. There is
 * no code path from an expression string to executable code.
 */

/**
 * Maximum AST nesting depth.
 *
 * This guards the recursive walk against stack exhaustion, not against
 * expensive work — that is what the step budget is for. It must be generous,
 * because jsep left-nests binary chains: `a + b + c + d` is four levels deep,
 * so a 60-term sum is 60 levels. A limit tuned for "suspiciously nested"
 * would reject ordinary arithmetic.
 */
const MAX_DEPTH = 256;

/** Maximum node visits per evaluation. */
const MAX_STEPS = 10_000;

/**
 * The step budget counts syntax nodes, not work: one `replace` or `concat`
 * that moves megabytes is one step, and three nested `replace` calls turned a
 * 100-character value into some 100 million characters in a single render.
 * So every value an expression produces is also bounded in size, and every
 * evaluation in time.
 */
/** The longest string an expression may produce. */
export const MAX_STRING_LENGTH = 1_000_000;
/** The longest array an expression may produce. */
export const MAX_ARRAY_LENGTH = 100_000;
/** The largest exponent `**` and `pow` take; past ±308 a double is ±Infinity or 0 anyway. */
export const MAX_EXPONENT = 1_000;
/** Wall-clock budget per evaluation, in milliseconds. */
const MAX_TIME_MS = 100;

const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Throws before a string of `length` characters is built, if it would be too long. */
export function ensureLength(length: number): void {
  if (length > MAX_STRING_LENGTH) {
    throw new ExpressionError(`Expression would produce a string longer than ${MAX_STRING_LENGTH} characters`);
  }
}

/**
 * `value` as text, as `String` would make it, refusing before it builds text
 * longer than an expression may produce. `String` on a list joins it, nested
 * lists too: a list of a thousand long texts, added to `''` or compared, made
 * hundreds of megabytes in one step, before any check (F-15).
 */
export function toText(value: unknown): string {
  if (!Array.isArray(value)) return typeof value === 'string' ? value : String(value);
  let length = -1;
  const open = new Set<unknown[]>();
  const join = (list: unknown[]): string => {
    // A list inside itself is empty text, as `String` makes it.
    if (open.has(list)) return '';
    open.add(list);
    const out = list
      .map((item) => {
        const part = Array.isArray(item) ? join(item) : item == null ? '' : String(item);
        ensureLength((length += Array.isArray(item) ? 1 : part.length + 1));
        return part;
      })
      .join(',');
    open.delete(list);
    return out;
  };
  return join(value);
}

/**
 * `value` as JSON text, as `JSON.stringify` makes it, refusing once the text
 * passes the size limit rather than after building all of it (F-15). Each
 * value is counted as it is written; an escaped character counts once, so
 * what is built stays within a few times the limit, then is checked whole.
 */
export function toJson(value: unknown): string {
  let length = 0;
  const out = JSON.stringify(value, function (this: unknown, key: string, v: unknown) {
    length += (typeof v === 'string' ? v.length : 4) + (Array.isArray(this) ? 1 : key.length + 3);
    ensureLength(length);
    return v;
  });
  ensureLength(out?.length ?? 0);
  return out ?? 'null';
}

/**
 * An operand as an operator reads it: a date as its time where a number is
 * wanted, a list or an object as its text, built within the limit.
 */
const operand = (value: unknown, number: boolean): unknown =>
  value === null || typeof value !== 'object' ? value : value instanceof Date ? (number ? value.getTime() : String(value)) : toText(value);

/** `value`, if it is no larger than an expression may produce. */
export function checkSize<T>(value: T): T {
  if (typeof value === 'string') ensureLength(value.length);
  if (Array.isArray(value) && value.length > MAX_ARRAY_LENGTH) {
    throw new ExpressionError(`Expression would produce an array longer than ${MAX_ARRAY_LENGTH} items`);
  }
  return value;
}

/** `exponent`, if it is within {@link MAX_EXPONENT}. */
export function checkExponent(exponent: number): number {
  if (Math.abs(exponent) > MAX_EXPONENT) {
    throw new ExpressionError(`Exponents are limited to ±${MAX_EXPONENT}`);
  }
  return exponent;
}

/** Property names that reach the prototype chain and must never be read. */
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** Throws for a name or key that reaches the prototype chain. */
export function assertAllowedKey(key: string): void {
  if (FORBIDDEN_KEYS.has(key)) throw new ExpressionError(`Access to '${key}' is not allowed`);
}

/**
 * Whether `key` is an own property of `target`, rather than one inherited
 * from its prototype. Works for primitives (`'abc'` owns `length`) and for
 * objects with a null prototype.
 *
 * Scopes are usually plain objects, so a bare `key in scope` would also answer
 * to everything on `Object.prototype` — `valueOf`, `hasOwnProperty`, and
 * `constructor`, which is the global `Object` function.
 */
export function hasOwn(target: unknown, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

/** AST node types the interpreter will evaluate. Anything else is rejected. */
const ALLOWED_NODES = new Set([
  'Literal',
  'Identifier',
  'MemberExpression',
  'CallExpression',
  'UnaryExpression',
  // jsep folds `&&`/`||`/`??` into BinaryExpression (no LogicalExpression).
  'BinaryExpression',
  'ConditionalExpression',
  'ArrayExpression',
]);

/** Unary operators an expression may use. */
const UNARY_OPERATORS = new Set(['-', '+', '!', '~']);

/** Binary operators an expression may use; `&&`, `||` and `??` short-circuit. */
const BINARY_OPERATORS = new Set(['&&', '||', '??', '+', '-', '*', '/', '%', '**', '==', '!=', '===', '!==', '<', '>', '<=', '>=', '&', '|', '^', '<<', '>>']);

/**
 * Everything the interpreter accepts, from the same sets it checks against,
 * so the published grammar can't drift from the code (TRU-02).
 */
export const expressionGrammar = Object.freeze({
  nodes: Object.freeze([...ALLOWED_NODES]),
  unaryOperators: Object.freeze([...UNARY_OPERATORS]),
  binaryOperators: Object.freeze([...BINARY_OPERATORS]),
  forbiddenNames: Object.freeze([...FORBIDDEN_KEYS]),
  limits: Object.freeze({ depth: MAX_DEPTH, steps: MAX_STEPS, timeMs: MAX_TIME_MS, stringLength: MAX_STRING_LENGTH, arrayLength: MAX_ARRAY_LENGTH, exponent: MAX_EXPONENT }),
});

export class ExpressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExpressionError';
  }
}

export interface EvaluateOptions {
  /** Variables and functions the expression may reference. */
  scope?: Record<string, unknown>;
  /** Override the step budget. */
  maxSteps?: number;
  /** Override the time budget, in milliseconds. */
  maxTimeMs?: number;
}

/** Parse an expression into an AST. Throws {@link ExpressionError} on bad syntax. */
export function parse(expression: string): Expression {
  // Parsed once, not again on every keystroke that recomputes the form: the
  // tree is only ever read. A few hundred kept, so a stream of different
  // expressions can't fill memory.
  let ast = parsed.get(expression);
  if (!ast) {
    try {
      ast = jsep(expression);
    } catch (error) {
      throw new ExpressionError(
        `Could not parse expression: ${error instanceof Error ? error.message : String(error)}`
      );
    }
    if (parsed.size >= 500) parsed.clear();
    parsed.set(expression, ast);
  }
  return ast;
}

const parsed = new Map<string, Expression>();

/**
 * Evaluate a parsed expression against a scope.
 *
 * The grammar has no loops and no assignment, so evaluation terminates
 * structurally; the depth and step budgets guard against pathological input
 * rather than non-termination.
 */
export function evaluateAst(node: Expression, options: EvaluateOptions = {}): unknown {
  return evaluateWithin(node, options.scope ?? {}, createBudget(options));
}

/**
 * The steps and time one evaluation may use. A pipeline evaluates several
 * expressions — the value, then each pipe's arguments — and shares one
 * budget across all of them; each starting afresh multiplied the limits by
 * the number of pipes.
 */
export interface Budget {
  steps: number;
  readonly maxSteps: number;
  readonly started: number;
  readonly maxTime: number;
}

export function createBudget(options: Pick<EvaluateOptions, 'maxSteps' | 'maxTimeMs'> = {}): Budget {
  return { steps: 0, maxSteps: options.maxSteps ?? MAX_STEPS, started: clock(), maxTime: options.maxTimeMs ?? MAX_TIME_MS };
}

/** Count one step against `budget`, and throw once it or the time is used up. */
export function spend(budget: Budget): void {
  if (++budget.steps > budget.maxSteps) {
    throw new ExpressionError(`Expression exceeded ${budget.maxSteps} evaluation steps`);
  }
  if (clock() - budget.started > budget.maxTime) {
    throw new ExpressionError(`Expression took longer than ${budget.maxTime} ms`);
  }
}

/** Evaluate `node` against `scope`, drawing on `budget`. */
export function evaluateWithin(node: Expression, scope: Record<string, unknown>, budget: Budget): unknown {
  function walk(current: Expression, depth: number): unknown {
    if (depth > MAX_DEPTH) {
      throw new ExpressionError(`Expression nests deeper than ${MAX_DEPTH} levels`);
    }

    spend(budget);
    if (!ALLOWED_NODES.has(current.type)) {
      // Assignment, `new`, arrow/function literals, tagged templates and
      // sequences all land here.
      throw new ExpressionError(`Expression syntax not allowed: ${current.type}`);
    }

    switch (current.type) {
      case 'Literal':
        return (current as Ast.Literal).value;

      case 'Identifier': {
        const name = (current as Ast.Identifier).name;
        if (FORBIDDEN_KEYS.has(name)) {
          throw new ExpressionError(`Access to '${name}' is not allowed`);
        }
        if (!hasOwn(scope, name)) {
          // Unknown identifiers resolve to undefined rather than throwing, so
          // an expression over a not-yet-filled field behaves like empty.
          // Names inherited from Object.prototype are unknown too.
          return undefined;
        }
        return scope[name];
      }

      case 'MemberExpression': {
        const member = current as Ast.MemberExpression;
        const object = walk(member.object as Expression, depth + 1);
        if (object == null) return undefined;

        const key = member.computed
          ? toText(walk(member.property as Expression, depth + 1))
          : (member.property as Ast.Identifier).name;

        if (FORBIDDEN_KEYS.has(key)) {
          throw new ExpressionError(`Access to '${key}' is not allowed`);
        }
        const value = (object as Record<string, unknown>)[key];
        // Own properties, and inherited data such as a File's `size`, are
        // readable. Inherited methods (`toString`, `map`, `call`…) are never
        // handed out: an expression can't call one directly (see
        // CallExpression), and shouldn't be able to pass one to a function
        // that would.
        if (typeof value === 'function' && !hasOwn(object, key)) return undefined;
        return value;
      }

      case 'CallExpression': {
        const call = current as Ast.CallExpression;

        // Only a plain identifier may be called, and only when it resolves to
        // a function supplied in the scope. `obj.method()` is rejected —
        // that is how you reach `constructor` and escape the sandbox.
        if (call.callee.type !== 'Identifier') {
          throw new ExpressionError('Only direct calls to allowlisted functions are permitted');
        }
        const name = (call.callee as Ast.Identifier).name;
        if (FORBIDDEN_KEYS.has(name)) {
          throw new ExpressionError(`Access to '${name}' is not allowed`);
        }
        // Own properties only, so `valueOf()` is unknown rather than a call
        // into Object.prototype.
        const fn = hasOwn(scope, name) ? scope[name] : undefined;
        if (typeof fn !== 'function') {
          throw new ExpressionError(`Unknown function: ${name}`);
        }
        const args = call.arguments.map((arg) => walk(arg as Expression, depth + 1));
        // The built-ins check their own output before building it; a function
        // supplied in the scope is checked once it returns.
        return checkSize((fn as (...a: unknown[]) => unknown)(...args));
      }

      case 'UnaryExpression': {
        const unary = current as Ast.UnaryExpression;
        if (!UNARY_OPERATORS.has(unary.operator)) throw new ExpressionError(`Unsupported unary operator: ${unary.operator}`);
        const value = walk(unary.argument as Expression, depth + 1);
        const argument = unary.operator === '!' ? value : operand(value, true);
        switch (unary.operator) {
          case '-':
            return -(argument as number);
          case '+':
            return +(argument as number);
          case '!':
            return !argument;
          case '~':
            return ~(argument as number);
          default:
            throw new ExpressionError(`Unsupported unary operator: ${unary.operator}`);
        }
      }

      case 'BinaryExpression': {
        const binary = current as Ast.BinaryExpression;
        if (!BINARY_OPERATORS.has(binary.operator)) throw new ExpressionError(`Unsupported operator: ${binary.operator}`);
        const left = walk(binary.left as Expression, depth + 1);

        // jsep parses `&&`, `||` and `??` as BinaryExpression rather than a
        // separate LogicalExpression, so short-circuiting is handled here.
        // Without it, `hasDiscount && applyDiscount(total)` would always call.
        switch (binary.operator) {
          case '&&':
            return left ? walk(binary.right as Expression, depth + 1) : left;
          case '||':
            return left ? left : walk(binary.right as Expression, depth + 1);
          case '??':
            return left ?? walk(binary.right as Expression, depth + 1);
          default:
            break;
        }

        return checkSize(applyBinary(binary.operator, left, walk(binary.right as Expression, depth + 1)));
      }

      case 'ConditionalExpression': {
        const conditional = current as Ast.ConditionalExpression;
        return walk(conditional.test as Expression, depth + 1)
          ? walk(conditional.consequent as Expression, depth + 1)
          : walk(conditional.alternate as Expression, depth + 1);
      }

      case 'ArrayExpression': {
        const array = current as Ast.ArrayExpression;
        return checkSize(
          array.elements.map((element) => (element ? walk(element as Expression, depth + 1) : undefined))
        );
      }

      default:
        throw new ExpressionError(`Expression syntax not allowed: ${current.type}`);
    }
  }

  return walk(node, 0);
}

function applyBinary(operator: string, leftValue: unknown, rightValue: unknown): unknown {
  // Converted as JavaScript would, but within the size limit: a list joins
  // into text for `+`, `<` and `-` alike. Two objects are compared as
  // themselves by `==`, and `===` converts nothing.
  const loose = operator === '==' || operator === '!=';
  const keep = operator === '===' || operator === '!==' || (loose && typeof leftValue === 'object' && !!leftValue && typeof rightValue === 'object' && !!rightValue);
  const number = !loose && operator !== '+';
  const left = keep ? leftValue : operand(leftValue, number);
  const right = keep ? rightValue : operand(rightValue, number);
  switch (operator) {
    case '+':
      // Numeric when both sides are numbers, string concatenation otherwise —
      // matching what a form author expects from `firstName + ' ' + lastName`.
      // The text's length is checked before it is built.
      if (typeof left === 'string' || typeof right === 'string') ensureLength(toText(left).length + toText(right).length);
      return (left as number) + (right as number);
    case '-':
      return (left as number) - (right as number);
    case '*':
      return (left as number) * (right as number);
    case '/':
      return (left as number) / (right as number);
    case '%':
      return (left as number) % (right as number);
    case '**':
      return (left as number) ** checkExponent(Number(right));
    case '==':
      return left == right; // eslint-disable-line eqeqeq
    case '!=':
      return left != right; // eslint-disable-line eqeqeq
    case '===':
      return left === right;
    case '!==':
      return left !== right;
    case '<':
      return (left as number) < (right as number);
    case '>':
      return (left as number) > (right as number);
    case '<=':
      return (left as number) <= (right as number);
    case '>=':
      return (left as number) >= (right as number);
    case '&':
      return (left as number) & (right as number);
    case '|':
      return (left as number) | (right as number);
    case '^':
      return (left as number) ^ (right as number);
    case '<<':
      return (left as number) << (right as number);
    case '>>':
      return (left as number) >> (right as number);
    default:
      throw new ExpressionError(`Unsupported operator: ${operator}`);
  }
}

/** Parse and evaluate in one step. */
export function evaluate(expression: string, options: EvaluateOptions = {}): unknown {
  return evaluateAst(parse(expression), options);
}
