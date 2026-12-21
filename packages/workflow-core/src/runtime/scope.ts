/**
 * What expressions in a step's settings can read, and settings
 * rendered for a handler.
 */
import { builtInFunctions, ExpressionError, renderTemplate, templatePaths, templateValue, workflowFunctions } from '@kraftwizard/expressions';
import type { SettingsField, StepManifest } from '../steps/types';

export interface ScopeData {
  steps: Record<string, unknown>;
  vars: Record<string, unknown>;
  run: { id: string; startedAt?: string; version: number | null; mode: string };
  env: Record<string, unknown>;
  secrets: Record<string, string>;
  item?: unknown;
  index?: number;
}

/**
 * The scope an expression is evaluated in. Built on a null prototype;
 * step IDs can't collide with function names because `validate()` reserves
 * those.
 */
export function buildScope(d: ScopeData): Record<string, unknown> {
  const scope: Record<string, unknown> = Object.assign(Object.create(null) as Record<string, unknown>, builtInFunctions, workflowFunctions, d.steps);
  scope.vars = d.vars;
  scope.run = d.run;
  scope.env = d.env;
  scope.secrets = d.secrets;
  if (d.index !== undefined) {
    scope.item = d.item;
    scope.index = d.index;
  }
  return scope;
}

/** Secret names templates in these settings read, so they can be fetched first. */
export function secretNames(values: unknown): string[] {
  const out = new Set<string>();
  const visit = (v: unknown) => {
    if (typeof v === 'string') {
      if (v.includes('secrets.')) for (const p of templatePaths(v)) if (p.startsWith('secrets.')) out.add(p.split('.')[1]);
    } else if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') Object.values(v).forEach(visit);
  };
  visit(values);
  return [...out];
}

const textOf = (v: unknown): string => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const acceptsTemplates = (f: SettingsField) => f.template ?? ['text', 'textarea', 'code', 'number'].includes(f.type);

const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** A step's time budget for its templates: how long, and when it ends by `performance.now()`. */
export interface RenderDeadline {
  ms: number;
  until: number;
}
export const renderDeadline = (ms: number): RenderDeadline => ({ ms, until: clock() + ms });

const overBudget = (d: RenderDeadline) => new ExpressionError(`The step’s templates took longer than ${d.ms} ms`);

/** What is left of a step's template budget, for one render; an error once it has run out. */
export function renderBudget(d: RenderDeadline | undefined): { maxRenderMs?: number } {
  if (d === undefined) return {};
  const left = Math.floor(d.until - clock());
  if (left <= 0) throw overBudget(d);
  return { maxRenderMs: left };
}

/** Runs a render on the step's budget; running out reports the budget the step was given, not what was left of it. */
export function withBudget<T>(d: RenderDeadline | undefined, render: (budget: { maxRenderMs?: number }) => T): T {
  const budget = renderBudget(d);
  try {
    return render(budget);
  } catch (e) {
    if (d && e instanceof Error && e.name === 'ExpressionError' && /^The template took longer than/.test(e.message)) throw overBudget(d);
    throw e;
  }
}

/**
 * Settings with templates evaluated and coerced to each field's type: text
 * fields to text, numbers to numbers, switches to booleans. A field that
 * isn't in the manifest is passed through as written.
 */
export function renderSettings(manifest: StepManifest, raw: Record<string, unknown>, scope: Record<string, unknown>, o: { until?: RenderDeadline } = {}): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  for (const f of manifest.settings) {
    let v = raw[f.name];
    if (v === undefined) v = f.defaultValue;
    if (typeof v === 'string' && v.includes('{{') && acceptsTemplates(f)) {
      const text = v;
      try {
        v = withBudget(o.until, (budget) => (f.type === 'number' ? templateValue(text, { scope, ...budget }) : renderTemplate(text, { scope, ...budget })));
      } catch (e) {
        // Say which setting it was (TST-09).
        throw Object.assign(e instanceof Error ? e : new Error(String(e)), { field: f.name });
      }
    }
    if (f.type === 'number' && v !== undefined && v !== '') v = Number(v);
    else if (f.type === 'switch') v = v === true || v === 'true';
    else if (['text', 'textarea', 'code'].includes(f.type) && v !== undefined) v = textOf(v);
    out[f.name] = v;
  }
  return out;
}

/* --------------------------- secret redaction (TEN-07) --------------------------- */

/**
 * The values of the host's `env` constants listed in `names`, to be
 * redacted like secrets: each string or number under each name, nested ones
 * included. A name that isn't in `env` is ignored.
 */
export function envSecrets(env: Record<string, unknown> | undefined, names: readonly string[] | undefined): string[] {
  const out = new Set<string>();
  const visit = (v: unknown) => {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint') out.add(String(v));
    else if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') Object.values(v).forEach(visit);
  };
  for (const name of names ?? []) if (env && Object.prototype.hasOwnProperty.call(env, name)) visit(env[name]);
  return [...out].filter(Boolean);
}

/** What a secret is replaced with wherever a run shows it. */
export const REDACTED = '••••••';

/**
 * A copy of `value` with every occurrence of each secret replaced. Secrets
 * shorter than 4 characters aren't redacted inside other text: they would
 * mangle unrelated words, and are too short to be real secrets.
 */
export function redact<T>(value: T, secrets: readonly string[]): T {
  const list = [...new Set(secrets.filter((s) => typeof s === 'string' && s.length > 0))].sort((a, b) => b.length - a.length);
  if (!list.length) return value;
  const scrub = (text: string): string => {
    let out = text;
    for (const s of list) {
      if (out === s) return REDACTED;
      if (s.length >= 4 && out.includes(s)) out = out.split(s).join(REDACTED);
    }
    return out;
  };
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return scrub(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) o[k] = walk(x);
      return o;
    }
    return v;
  };
  return walk(value) as T;
}
