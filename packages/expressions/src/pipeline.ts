/**
 * Pipes and `{{ }}` templates (MAP-02, MAP-03).
 *
 * Workflow settings interpolate expressions inside `{{ }}`, and pipes are
 * shorthand for a function applied to the value on their left:
 *
 *     {{ form.workEmail | domain }}            ≡ domain(form.workEmail)
 *     {{ form.company | default:"—" | upper }} ≡ upper(default(form.company, "—"))
 *
 * jsep reads `|` as bitwise OR, so a pipeline is split before parsing: at a
 * `|` that is outside strings, brackets and parentheses and isn't half of
 * `||`. Each piece is then an ordinary expression for the allowlist
 * interpreter, so pipes add no way to reach the host — and every value a
 * pipe returns is checked against the same size budget (SEC-06).
 *
 * In `evaluateExpression`, which forms use, `|` stays bitwise OR unless the
 * caller opts in with `pipes: true` (see its docs).
 */
import type { Expression } from './ast';
import { builtInFunctions } from './functions';
import { assertAllowedKey, checkSize, createBudget, ensureLength, evaluateWithin, ExpressionError, hasOwn, parse, spend, toJson, type EvaluateOptions } from './interpreter';

/** A pipe: the value on its left, then the arguments after `:`. */
export type Pipe = (value: unknown, ...args: unknown[]) => unknown;

export interface PipeCall {
  /** The pipe's name, e.g. `default`. */
  name: string;
  /** Each argument's source, e.g. `"—"`. */
  args: string[];
}

export interface Pipeline {
  /** The expression before the first pipe. */
  expression: string;
  pipes: PipeCall[];
}

const NAME = /^[A-Za-z_$][\w$]*$/;
const QUOTES = new Set(['"', "'", '`']);

/**
 * Split `source` at every character in `separators` that sits at the top
 * level: outside strings and brackets. `||` is never a separator.
 */
function splitTopLevel(source: string, separator: '|' | ','): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (QUOTES.has(ch)) quote = ch;
    else if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === separator && depth === 0) {
      if (separator === '|' && (source[i + 1] === '|' || source[i - 1] === '|')) continue;
      parts.push(source.slice(start, i));
      start = i + 1;
    }
  }
  if (quote) throw new ExpressionError('Unclosed string');
  parts.push(source.slice(start));
  return parts;
}

/** The expression and the pipes applied to it. Throws on a malformed pipe. */
export function splitPipeline(source: string): Pipeline {
  const [expression, ...rest] = splitTopLevel(source, '|');
  const pipes = rest.map((segment) => {
    const text = segment.trim();
    const colon = text.indexOf(':');
    const name = (colon === -1 ? text : text.slice(0, colon)).trim();
    if (!NAME.test(name)) throw new ExpressionError(`“${text || '|'}” isn’t a pipe — write | name or | name:argument`);
    const args = colon === -1 ? [] : splitTopLevel(text.slice(colon + 1), ',').map((a) => a.trim());
    if (args.some((a) => !a)) throw new ExpressionError(`The pipe ${name} has an empty argument`);
    return { name, args };
  });
  return { expression: expression.trim(), pipes };
}

const fn = builtInFunctions as unknown as Record<string, (...args: unknown[]) => unknown>;

/**
 * Kept for compatibility: `domain` is a built-in function now, like every
 * other workflow addition (MAP-04). Spreading this into a scope is harmless.
 */
export const workflowFunctions: Record<string, (...args: never[]) => unknown> = {
  domain: builtInFunctions.domain,
};

/**
 * The pipes, by name. A pipe is sugar for the function of the same name with
 * the value on its left first — `x | lower` is `lower(x)` — and these are
 * those very functions. Four pipes shipped with behaviour of their own and
 * keep it, so no template changes what it renders:
 *
 * - `| count` is 1 for a single non-empty value (`count(x)` counts lists only);
 * - `| join` separates with `", "` (`join(list)` with `","`);
 * - `| currency` defaults to EUR (`formatCurrency(x)` to USD);
 * - `| number` is `toNumber(x)`.
 *
 * Any other function in the scope is a pipe too: `x | substring:0, 3` is
 * `substring(x, 0, 3)`.
 */
export const builtInPipes: Record<string, Pipe> = {
  lower: fn.lower,
  upper: fn.upper,
  trim: fn.trim,
  first: fn.first,
  domain: fn.domain,
  default: fn.default,
  round: fn.round,
  number: fn.toNumber,
  currency: (v, currency, locale) => fn.formatCurrency(v, currency ?? 'EUR', locale),
  count: (v) => (Array.isArray(v) ? v.length : v == null || v === '' ? 0 : 1),
  join: (v, separator) => fn.join(v, separator ?? ', '),
  json: fn.json,
};

export interface PipelineOptions extends EvaluateOptions {
  /** Pipes by name. Defaults to {@link builtInPipes}. */
  pipes?: Record<string, Pipe>;
}

/**
 * Evaluate an expression with pipes. The value and every pipe's arguments
 * share one step and time budget, and each pipe is a step of its own: a
 * chain can't run longer, or do more, than one expression may.
 */
export function evaluatePipeline(source: string, options: PipelineOptions = {}): unknown {
  const { pipes = builtInPipes, scope = {}, ...limits } = options;
  const { expression, pipes: calls } = splitPipeline(source);
  if (!expression) throw new ExpressionError('Empty expression');
  const budget = createBudget(limits);
  let value = evaluateWithin(parse(expression), scope, budget);
  for (const call of calls) {
    const pipe = pipeNamed(call.name, pipes, scope);
    if (!pipe) throw new ExpressionError(`Unknown pipe: ${call.name}`);
    const args = call.args.map((a) => evaluateWithin(parse(a), scope, budget));
    spend(budget);
    value = checkSize(pipe(value, ...args));
  }
  return value;
}

/** The pipe `name`: a pipe of its own, else the function of that name in the scope. */
function pipeNamed(name: string, pipes: Record<string, Pipe>, scope: Record<string, unknown>): Pipe | undefined {
  assertAllowedKey(name);
  if (hasOwn(pipes, name) && typeof pipes[name] === 'function') return pipes[name];
  return hasOwn(scope, name) && typeof scope[name] === 'function' ? (scope[name] as Pipe) : undefined;
}

/* ------------------------------------------------------------------------ */

export type TemplatePart =
  | { kind: 'text'; text: string }
  | { kind: 'expression'; source: string; start: number; end: number };

/**
 * A template's text and `{{ }}` parts. Throws on an unclosed `{{` or an empty
 * one; the parts themselves aren't parsed here.
 */
export function parseTemplate(text: string): TemplatePart[] {
  const parts: TemplatePart[] = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{{', i);
    if (open === -1) {
      parts.push({ kind: 'text', text: text.slice(i) });
      break;
    }
    if (open > i) parts.push({ kind: 'text', text: text.slice(i, open) });
    const close = findClose(text, open + 2);
    if (close === -1) throw new ExpressionError('A {{ is never closed with }}');
    const source = text.slice(open + 2, close).trim();
    if (!source) throw new ExpressionError('Empty {{ }}');
    parts.push({ kind: 'expression', source, start: open, end: close + 2 });
    i = close + 2;
  }
  return parts;
}

/** The `}}` that closes a `{{`, skipping any inside strings. */
function findClose(text: string, from: number): number {
  let quote: string | null = null;
  for (let i = from; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
    } else if (QUOTES.has(ch)) quote = ch;
    else if (ch === '}' && text[i + 1] === '}') return i;
  }
  return -1;
}

export interface TemplateOptions extends PipelineOptions {
  /** How a value becomes text. Defaults to `''` for null, JSON for objects. */
  stringify?: (value: unknown) => string;
  /**
   * The whole render's time budget, in ms, shared by all its `{{ }}` — each
   * still has `maxTimeMs` of its own. Without it, a template of many
   * expressions can run for as long as their budgets add up to.
   */
  maxRenderMs?: number;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** A pipeline's options with the time left before `until`, or an error once it has run out. */
function budgeted(pipeline: PipelineOptions, until: number, maxRenderMs: number | undefined): PipelineOptions {
  if (maxRenderMs === undefined) return pipeline;
  const left = until - now();
  if (left <= 0) throw new ExpressionError(`The template took longer than ${maxRenderMs} ms`);
  return { ...pipeline, maxTimeMs: Math.min(pipeline.maxTimeMs ?? Infinity, left, 100_000) };
}

const defaultStringify = (v: unknown): string =>
  v == null ? '' : typeof v === 'object' ? toJson(v) : String(v);

/**
 * `source` evaluated within the render's time. An expression whose own limit
 * was cut to what the render had left says the render ran out, not that it
 * took longer than the fraction of a millisecond it was given.
 */
function evaluateWithinRender(source: string, pipeline: PipelineOptions, until: number, maxRenderMs: number | undefined): unknown {
  try {
    return evaluatePipeline(source, budgeted(pipeline, until, maxRenderMs));
  } catch (error) {
    if (maxRenderMs !== undefined && error instanceof ExpressionError && /took longer than/.test(error.message) && now() >= until) {
      throw new ExpressionError(`The template took longer than ${maxRenderMs} ms`);
    }
    throw error;
  }
}

/** A template rendered to text. */
export function renderTemplate(text: string, options: TemplateOptions = {}): string {
  const { stringify = defaultStringify, maxRenderMs, ...pipeline } = options;
  const until = maxRenderMs === undefined ? Infinity : now() + maxRenderMs;
  let out = '';
  for (const part of parseTemplate(text)) {
    out += part.kind === 'text' ? part.text : stringify(evaluateWithinRender(part.source, pipeline, until, maxRenderMs));
    ensureLength(out.length);
  }
  return out;
}

/**
 * A template's value. A template that is exactly one `{{ }}` keeps the
 * value's type — a list stays a list — and anything else renders to text.
 */
export function templateValue(text: string, options: TemplateOptions = {}): unknown {
  const parts = parseTemplate(text).filter((p) => p.kind === 'expression' || p.text.trim());
  const only = parts.length === 1 && parts[0].kind === 'expression' ? parts[0] : null;
  if (only) {
    const { stringify: _ignored, maxRenderMs, ...pipeline } = options;
    void _ignored;
    return evaluateWithinRender(only.source, pipeline, maxRenderMs === undefined ? Infinity : now() + maxRenderMs, maxRenderMs);
  }
  return renderTemplate(text, options);
}

/* ------------------------------------------------------------------------ */

export type TemplateIssueCode = 'template.unclosed' | 'template.empty' | 'template.syntax' | 'template.function' | 'template.pipe';

export interface TemplateIssue {
  code: TemplateIssueCode;
  message: string;
  /** Where the problem starts in the text. */
  index: number;
}

export interface TemplateCheckOptions {
  /** Function names an expression may call. Defaults to the built-ins plus {@link workflowFunctions}. */
  functions?: Iterable<string>;
  /** Pipe names. Defaults to {@link builtInPipes}. */
  pipes?: Iterable<string>;
}

/** Problems in a template, without evaluating it. */
export function templateIssues(text: string, options: TemplateCheckOptions = {}): TemplateIssue[] {
  const functions = new Set(options.functions ?? [...Object.keys(builtInFunctions), ...Object.keys(workflowFunctions)]);
  const pipes = new Set(options.pipes ?? Object.keys(builtInPipes));
  let parts: TemplatePart[];
  try {
    parts = parseTemplate(text);
  } catch (e) {
    const message = (e as Error).message;
    const code = /never closed/.test(message) ? 'template.unclosed' : 'template.empty';
    const index = code === 'template.unclosed' ? text.lastIndexOf('{{') : text.indexOf('{{');
    return [{ code, message, index: Math.max(0, index) }];
  }
  const issues: TemplateIssue[] = [];
  for (const part of parts) {
    if (part.kind !== 'expression') continue;
    issues.push(...expressionIssues(part.source, { functions, pipes }, part.start));
  }
  return issues;
}

/** Problems in one expression with pipes, as written inside `{{ }}` or a condition. */
export function expressionIssues(
  source: string,
  options: TemplateCheckOptions = {},
  index = 0
): TemplateIssue[] {
  const functions = new Set(options.functions ?? [...Object.keys(builtInFunctions), ...Object.keys(workflowFunctions)]);
  const pipes = new Set(options.pipes ?? Object.keys(builtInPipes));
  const issues: TemplateIssue[] = [];
  let pipeline: Pipeline;
  try {
    pipeline = splitPipeline(source);
  } catch (e) {
    return [{ code: 'template.syntax', message: (e as Error).message, index }];
  }
  const sources = [pipeline.expression, ...pipeline.pipes.flatMap((p) => p.args)];
  for (const s of sources) {
    let ast: Expression;
    try {
      ast = parse(s);
    } catch (e) {
      issues.push({ code: 'template.syntax', message: (e as Error).message.replace(/^Could not parse expression: /, ''), index });
      continue;
    }
    for (const name of calledNames(ast)) {
      if (!functions.has(name)) issues.push({ code: 'template.function', message: `${name}() isn’t a function you can use here`, index });
    }
  }
  for (const p of pipeline.pipes) {
    // Every function is a pipe as well (`x | f:a` is `f(x, a)`).
    if (!pipes.has(p.name) && !functions.has(p.name)) issues.push({ code: 'template.pipe', message: `| ${p.name} isn’t a pipe you can use here`, index });
  }
  return issues;
}

function calledNames(ast: Expression): string[] {
  const out: string[] = [];
  walk(ast, (node) => {
    if (node.type === 'CallExpression') {
      const callee = node.callee as Expression;
      if (callee?.type === 'Identifier') out.push(String(callee.name));
    }
  });
  return out;
}

function walk(node: unknown, visit: (node: Expression) => void): void {
  if (!node || typeof node !== 'object') return;
  const current = node as Expression;
  if (typeof current.type === 'string') visit(current);
  for (const value of Object.values(current)) {
    if (Array.isArray(value)) value.forEach((v) => walk(v, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}

/**
 * The data paths an expression with pipes reads: `form.workEmail`,
 * `score.value`, `vars.total`. Function names aren't paths; a computed
 * member (`list[0]`) ends the path.
 */
export function expressionPaths(source: string): string[] {
  const found = new Set<string>();
  let pipeline: Pipeline;
  try {
    pipeline = splitPipeline(source);
  } catch {
    return [];
  }
  for (const s of [pipeline.expression, ...pipeline.pipes.flatMap((p) => p.args)]) {
    let ast: Expression;
    try {
      ast = parse(s);
    } catch {
      continue;
    }
    collect(ast);
  }
  function collect(node: unknown): void {
    if (!node || typeof node !== 'object') return;
    const n = node as Expression;
    if (n.type === 'MemberExpression' || n.type === 'Identifier') {
      const path = pathOf(n);
      if (path) {
        found.add(path);
        if (n.type === 'MemberExpression' && (n as unknown as { computed: boolean }).computed) collect(n.property);
        return;
      }
    }
    if (n.type === 'CallExpression') {
      ((n.arguments as unknown[]) || []).forEach(collect);
      return;
    }
    for (const value of Object.values(n)) {
      if (Array.isArray(value)) value.forEach(collect);
      else if (value && typeof value === 'object') collect(value);
    }
  }
  return [...found];
}

const isComputed = (node: Expression): boolean =>
  node.type === 'MemberExpression' && ((node as unknown as { computed: boolean }).computed || isComputed((node as unknown as { object: Expression }).object));

function pathOf(node: Expression): string | null {
  if (node.type === 'Identifier') return String(node.name);
  if (node.type === 'MemberExpression') {
    const m = node as unknown as { object: Expression; property: Expression; computed: boolean };
    const base = pathOf(m.object);
    if (!base) return null;
    // A computed member ends the path: `list[0].name` reads `list`.
    if (m.computed || isComputed(m.object)) return base;
    return `${base}.${String(m.property.name)}`;
  }
  return null;
}

/** Every data path a template reads. */
export function templatePaths(text: string): string[] {
  let parts: TemplatePart[];
  try {
    parts = parseTemplate(text);
  } catch {
    return [];
  }
  const out = new Set<string>();
  for (const p of parts) if (p.kind === 'expression') expressionPaths(p.source).forEach((x) => out.add(x));
  return [...out];
}
