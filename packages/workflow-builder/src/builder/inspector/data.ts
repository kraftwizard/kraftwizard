/**
 * What the inspector shows about data: each step's output (from the last
 * test run, a pin, or a sample built from the step's output schema), the
 * scope a `{{ }}` template in a step's settings can read, completions for
 * the template editor, masking of personal data, and the condition rows as
 * one expression and back. Templates are evaluated by
 * `@kraftwizard/expressions`, the same code the runtime uses.
 */
import {
  builtInFunctions,
  functionNames,
  builtInPipes,
  expressionIssues,
  templateValue,
  workflowFunctions,
} from '@kraftwizard/expressions';
import {
  OPERATORS,
  ancestors,
  indexGraph,
  loopOf,
  outputOf,
  sampleDecisionValues,
  sampleFromSchema,
  topoOrder,
  type Condition,
  type DecisionForm,
  type JsonSchema,
  type OperatorId,
  type RunRecord,
  type StepRegistry,
  type WorkflowDefinition,
  type WorkflowNode,
} from '@kraftwizard/workflow-core';
import { formOutputSchema, type FormSchemaLike } from './form-output';

/** What a secret reads as in previews: its value never reaches the editor. */
export const SECRET_PLACEHOLDER = '••••••';

export interface PreviewData {
  /** Step outputs by step ID. */
  steps: Record<string, unknown>;
  /** Every Set variable step's value, in run order; {@link varsFor} picks those a step can read. */
  setters: Array<{ nodeId: string; name: string; value: unknown; skipped: boolean }>;
  run: { id: string; startedAt: string; version: number | null; mode: string };
  env: Record<string, unknown>;
  secrets: Record<string, string>;
  /** Whether the step outputs come from a test run rather than samples. */
  fromRun: boolean;
}

export interface PreviewSources {
  definition: WorkflowDefinition;
  registry: StepRegistry;
  record: RunRecord | null;
  pins: Record<string, unknown>;
  testInput: unknown;
  env?: Record<string, unknown>;
  secrets?: readonly string[];
  /** The host's form schemas by form ID, so the form trigger's output lists the form's fields. */
  formSchema?: FormSchemas;
}

/** The host's form schemas by form ID: `{ fields }` or a field list, or nothing when it doesn't know the form. */
export type FormSchemas = (formId: string) => FormSchemaLike | null | undefined;

/** A step's output schema: a form trigger's from its form when the host supplies it, otherwise as its settings shape it. */
export function outputSchemaOf(node: WorkflowNode, registry: StepRegistry, formSchema?: FormSchemas): JsonSchema | undefined {
  const formId = node.type === 'trigger.form' && formSchema ? node.settings?.form : undefined;
  if (typeof formId === 'string' && formId) {
    let form: FormSchemaLike | null | undefined;
    try {
      form = formSchema!(formId);
    } catch {
      form = undefined;
    }
    if (form) return formOutputSchema(form);
  }
  // Typed for its settings (CAT-13): a step's `outputFor` (MAP-05), Transform data's keys, a manual start's form, an App event's payload.
  try {
    return outputOf(registry, node.type, node.settings ?? {});
  } catch {
    return registry.get(node.type)?.output;
  }
}

/** A manual start's input form, when it has fields to ask. */
export function startForm(def: WorkflowDefinition): DecisionForm | null {
  const form = def.nodes.find((n) => n.type === 'trigger.manual')?.settings?.form as DecisionForm | null | undefined;
  return form && Array.isArray(form.fields) && form.fields.length ? form : null;
}

/**
 * Test input generated from a form trigger's form, or answers that
 * pass a manual start's input form; undefined when there is none
 * to generate from.
 */
export function formTestInput(def: WorkflowDefinition, registry: StepRegistry, formSchema?: FormSchemas): Record<string, unknown> | undefined {
  const start = startForm(def);
  if (start) return sampleDecisionValues(start);
  const trigger = def.nodes.find((n) => n.type === 'trigger.form');
  const schema = trigger && formSchema ? outputSchemaOf(trigger, registry, formSchema) : undefined;
  return schema && schema !== registry.get('trigger.form')?.output ? (sampleFromSchema(schema) as Record<string, unknown>) : undefined;
}

const scopeOf = (steps: Record<string, unknown>, rest: Record<string, unknown>): Record<string, unknown> =>
  Object.assign(Object.create(null) as Record<string, unknown>, builtInFunctions, workflowFunctions, steps, rest);

/** Each step's output and the run-level values, as the runtime would see them. */
export function previewData(src: PreviewSources): PreviewData {
  const { definition: def, registry, record, pins } = src;
  const steps: Record<string, unknown> = {};
  for (const n of def.nodes) {
    const m = registry.get(n.type);
    const ran = record?.steps[n.id];
    if (Object.prototype.hasOwnProperty.call(pins, n.id)) steps[n.id] = pins[n.id];
    else if (ran && ran.output !== undefined) steps[n.id] = ran.output;
    else if (m?.trigger && src.testInput != null && typeof src.testInput === 'object') {
      // Every field of the form is listed, even those the test input leaves out (MAP-06).
      const form = n.type === 'trigger.form' ? formTestInput({ ...def, nodes: [n] }, registry, src.formSchema) : undefined;
      steps[n.id] = form && !Array.isArray(src.testInput) ? { ...form, ...(src.testInput as Record<string, unknown>) } : src.testInput;
    } else steps[n.id] = sampleFromSchema(outputSchemaOf(n, registry, src.formSchema));
  }
  const secrets = Object.fromEntries((src.secrets ?? []).map((name) => [name, SECRET_PLACEHOLDER]));
  const env = { ...(src.env ?? {}) };
  const run = {
    id: record?.id ?? 'run_test',
    startedAt: record?.startedAt ?? new Date(Date.UTC(2026, 0, 1, 9)).toISOString(),
    version: def.version ?? null,
    mode: 'test',
  };
  // Set variable steps, in run order, each seeing the variables before it.
  const setters: PreviewData['setters'] = [];
  let order: string[];
  try {
    order = topoOrder(def);
  } catch {
    order = def.nodes.map((n) => n.id);
  }
  // One scope for them all, its `vars` filled in as each one runs: per step, they made a big workflow O(n²) (G-19).
  const byId = new Map(def.nodes.map((n) => [n.id, n]));
  const vars: Record<string, unknown> = {};
  const scope = scopeOf(steps, { vars, run, env, secrets });
  for (const id of order) {
    const n = byId.get(id);
    if (!n || n.type !== 'util.set') continue;
    const name = String(n.settings?.name ?? '').trim();
    if (!name) continue;
    const ran = record?.steps[id];
    const out = ran?.output as { value?: unknown } | undefined;
    const value = out && 'value' in out ? out.value : (evaluate(String(n.settings?.value ?? ''), scope).value ?? n.settings?.value);
    const skipped = !!record && ran?.status !== 'succeeded';
    setters.push({ nodeId: id, name, value, skipped });
    if (!skipped) vars[name] = value;
  }
  return { steps, setters, run, env, secrets, fromRun: !!record };
}

/** The variables `nodeId` can read: those set by earlier steps (that ran, when there is a run). */
export function varsFor(def: WorkflowDefinition, nodeId: string, data: PreviewData, index = indexGraph(def)): Record<string, unknown> {
  const before = ancestors(def, nodeId, index);
  const out: Record<string, unknown> = {};
  for (const s of data.setters) if (before.has(s.nodeId) && !s.skipped) out[s.name] = s.value;
  return out;
}

/** The scope a template in `nodeId`'s settings reads: earlier steps, vars, run, env, secrets, and the loop item. */
export function scopeFor(def: WorkflowDefinition, nodeId: string, data: PreviewData): Record<string, unknown> {
  const index = indexGraph(def);
  const before = ancestors(def, nodeId, index);
  const steps: Record<string, unknown> = {};
  for (const id of before) steps[id] = data.steps[id];
  const rest: Record<string, unknown> = { vars: varsFor(def, nodeId, data, index), run: data.run, env: data.env, secrets: data.secrets };
  const loop = loopOf(def, nodeId, index);
  // A For each has an item and its index; a Repeat only the pass's index, and its conditions read it too.
  if (loop && index.byId.get(loop)?.type === 'logic.loop') rest.item = loopItem(def, loop, data);
  if (loop || index.byId.get(nodeId)?.type === 'logic.while') rest.index = 0;
  return scopeOf(steps, rest);
}

/** The first item of a For each step's list, for previews inside its body. */
function loopItem(def: WorkflowDefinition, loopId: string, data: PreviewData): unknown {
  const n = def.nodes.find((x) => x.id === loopId);
  const r = evaluate(String(n?.settings?.items ?? ''), scopeFor(def, loopId, data));
  return Array.isArray(r.value) ? r.value[0] : null;
}

/** A template's value against a scope, or the error that stops it. */
export function evaluate(text: string, scope: Record<string, unknown>): { value?: unknown; error?: string } {
  try {
    return { value: templateValue(text, { scope }) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

export type DataType = 'text' | 'number' | 'yesno' | 'list' | 'object' | 'date' | 'empty';

export function typeOf(v: unknown): DataType {
  if (v === undefined || v === null) return 'empty';
  if (Array.isArray(v)) return 'list';
  if (typeof v === 'number') return 'number';
  if (typeof v === 'boolean') return 'yesno';
  if (typeof v === 'object') return 'object';
  if (/^\d{4}-\d{2}-\d{2}(T|$)/.test(String(v))) return 'date';
  return 'text';
}

/** An object's paths and values, two levels deep: `body.id`, `headers`. */
export function flatten(obj: unknown, prefix = '', depth = 0, out: Array<[string, unknown]> = []): Array<[string, unknown]> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith('_')) continue;
    const p = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && depth < 1 && Object.keys(v).length) flatten(v, p, depth + 1, out);
    else out.push([p, v]);
  }
  return out;
}

export const previewText = (v: unknown, max = 60): string => {
  const s = typeof v === 'string' ? v : (JSON.stringify(v) ?? '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

/* ------------------------------- completions ------------------------------- */

export type CompletionKind = 'var' | 'fn' | 'pipe';
export interface Completion {
  kind: CompletionKind;
  /** What replaces the typed token. */
  insert: string;
  label: string;
  /** A step name, or a description. */
  doc?: string;
  type?: DataType;
  /** Where the completion comes from, for grouping in the variable picker. */
  group: string;
  /** A sample value, shown in the variable picker. */
  sample?: unknown;
}

/** Each function's signature, for autocomplete; what it does is `fn.<name>` in the language packs. */
export const FUNCTION_DOCS = new Map<string, string>([
  ['upper', 'upper(x)'],
  ['lower', 'lower(x)'],
  ['trim', 'trim(x)'],
  ['concat', 'concat(a, b, …)'],
  ['len', 'len(x)'],
  ['substring', 'substring(x, start, end)'],
  ['replace', 'replace(x, find, with)'],
  ['split', 'split(x, sep)'],
  ['join', 'join(list, sep)'],
  ['contains', 'contains(x, value)'],
  ['startsWith', 'startsWith(x, text)'],
  ['endsWith', 'endsWith(x, text)'],
  ['round', 'round(x, places)'],
  ['abs', 'abs(x)'],
  ['ceil', 'ceil(x)'],
  ['floor', 'floor(x)'],
  ['pow', 'pow(x, y)'],
  ['sqrt', 'sqrt(x)'],
  ['log', 'log(x)'],
  ['log10', 'log10(x)'],
  ['exp', 'exp(x)'],
  ['fixed', 'fixed(x, places)'],
  ['min', 'min(a, b, …)'],
  ['max', 'max(a, b, …)'],
  ['sum', 'sum(list)'],
  ['sumOf', 'sumOf(rows, key)'],
  ['avg', 'avg(list)'],
  ['median', 'median(a, b, …)'],
  ['stdev', 'stdev(a, b, …)'],
  ['count', 'count(list)'],
  ['ifElse', 'ifElse(cond, a, b)'],
  ['isEmpty', 'isEmpty(x)'],
  ['coalesce', 'coalesce(a, b, …)'],
  ['toNumber', 'toNumber(x)'],
  ['toString', 'toString(x)'],
  ['toBoolean', 'toBoolean(x)'],
  ['formatNumber', 'formatNumber(x, locale)'],
  ['formatCurrency', 'formatCurrency(x, cur, locale)'],
  ['now', 'now()'],
  ['today', 'today()'],
  ['year', 'year(date)'],
  ['daysBetween', 'daysBetween(a, b)'],
  ['domain', 'domain(x)'],
  ['get', 'get(value, path, fallback)'],
  ['first', 'first(x)'],
  ['default', 'default(x, fallback)'],
  ['json', 'json(x)'],
  ['dateIn', 'dateIn(date, "Europe/Paris")'],
  ['timeIn', 'timeIn(date, "Europe/Paris")'],
  ['addDays', 'addDays(date, days, "Europe/Paris")'],
  ['addHours', 'addHours(date, hours)'],
  ['weekday', 'weekday(date, "Europe/Paris")'],
]);

/** Each pipe as it's inserted; what it does is `pipe.<name>` in the language packs. */
export const PIPE_DOCS = new Map<string, string>([
  ['lower', 'lower'],
  ['upper', 'upper'],
  ['trim', 'trim'],
  ['first', 'first'],
  ['domain', 'domain'],
  ['default', 'default:"—"'],
  ['round', 'round:2'],
  ['number', 'number'],
  ['currency', 'currency:"EUR"'],
  ['count', 'count'],
  ['join', 'join:", "'],
  ['json', 'json'],
]);

export interface CompletionContext {
  definition: WorkflowDefinition;
  registry: StepRegistry;
  nodeId: string;
  data: PreviewData;
  /** Secret names from the host; never values. */
  secrets: readonly string[];
  /** The host's form schemas, for the form trigger's fields. */
  formSchema?: FormSchemas;
  t: (key: string, vars?: Record<string, string | number> | null, fallback?: string) => string;
}

/** Every variable a template in `nodeId` can read, in run order: loop, earlier steps, vars, run, env, secrets. */
export function variables(c: CompletionContext): Completion[] {
  const { definition: def, data, t } = c;
  const index = indexGraph(def);
  const before = ancestors(def, c.nodeId, index);
  let order: string[];
  try {
    order = topoOrder(def, index).filter((id) => before.has(id));
  } catch {
    order = [...before];
  }
  const out: Completion[] = [];
  const loop = loopOf(def, c.nodeId, index);
  if (loop && index.byId.get(loop)?.type === 'logic.loop') {
    const item = (scopeFor(def, c.nodeId, data) as { item?: unknown }).item;
    out.push({ kind: 'var', insert: 'item', label: 'item', doc: t('vars.loop'), type: typeOf(item), group: 'loop', sample: item });
  }
  if (loop || index.byId.get(c.nodeId)?.type === 'logic.while') out.push({ kind: 'var', insert: 'index', label: 'index', doc: t('vars.loop'), type: 'number', group: 'loop', sample: 0 });
  for (const id of order) {
    const node = index.byId.get(id);
    if (!node) continue;
    const name = node.name ?? c.registry.get(node.type)?.label ?? id;
    let paths = flatten(data.steps[id]);
    if (!paths.length) {
      // No sample values (a form trigger with no test input): the schema's own keys.
      const props = outputSchemaOf(node, c.registry, c.formSchema)?.properties ?? {};
      paths = Object.keys(props).map((k) => [k, sampleFromSchema(props[k], k)]);
    }
    for (const [p, v] of paths) out.push({ kind: 'var', insert: `${id}.${p}`, label: `${id}.${p}`, doc: name, type: typeOf(v), group: id, sample: v });
  }
  for (const [k, v] of Object.entries(varsFor(def, c.nodeId, data, index))) out.push({ kind: 'var', insert: `vars.${k}`, label: `vars.${k}`, doc: t('vars.vars'), type: typeOf(v), group: 'vars', sample: v });
  for (const k of ['id', 'startedAt', 'version'] as const) {
    out.push({ kind: 'var', insert: `run.${k}`, label: `run.${k}`, doc: t('vars.run'), type: typeOf(data.run[k]), group: 'run', sample: data.run[k] });
  }
  for (const [k, v] of Object.entries(data.env)) out.push({ kind: 'var', insert: `env.${k}`, label: `env.${k}`, doc: t('vars.env'), type: typeOf(v), group: 'env', sample: v });
  for (const k of [...new Set(c.secrets)]) out.push({ kind: 'var', insert: `secrets.${k}`, label: `secrets.${k}`, doc: t('vars.secretTip'), group: 'secrets' });
  return out;
}

/** Every function a template can call. */
export const FUNCTION_NAMES: readonly string[] = [...new Set([...functionNames, ...Object.keys(workflowFunctions)])];

/** The functions a workflow can call: a step named after one hides it there, the name meaning the step. */
export const functionsIn = (definition: WorkflowDefinition): string[] => {
  const ids = new Set(definition.nodes.map((n) => n.id));
  return FUNCTION_NAMES.filter((name) => !ids.has(name));
};

/** Completions for the token being typed inside `{{ }}`: variables and functions, or pipes after `|`. */
export function completions(c: CompletionContext, token: string, kind: 'var' | 'pipe'): Completion[] {
  const { t } = c;
  let items: Completion[];
  const callable = functionsIn(c.definition);
  if (kind === 'pipe') {
    // Any function is a pipe too: `x | substring:0, 3` (MAP-03).
    items = [...new Set([...Object.keys(builtInPipes), ...callable])].map((name) => {
      const sig = PIPE_DOCS.get(name) ?? name;
      const doc = t(`pipe.${name}`, null, t(`fn.${name}`, null, ''));
      return { kind: 'pipe' as const, insert: sig, label: `| ${sig}`, doc: doc || undefined, group: 'pipes' };
    });
  } else {
    items = variables(c);
    if (!token.includes('.')) {
      for (const name of callable) {
        const doc = t(`fn.${name}`, null, '');
        items.push({ kind: 'fn', insert: `${name}(`, label: FUNCTION_DOCS.get(name) ?? `${name}(…)`, doc: doc || undefined, group: 'functions' });
      }
    }
  }
  const tl = token.toLowerCase();
  return items.filter((x) => !tl || x.label.toLowerCase().includes(tl)).slice(0, 40);
}

/**
 * What is being typed at `caret`: the token after `{{` (or after the last
 * `|`, for a pipe), or null when the caret is not inside an open `{{ }}`.
 */
export function tokenAt(value: string, caret: number): { token: string; kind: 'var' | 'pipe' } | null {
  const before = value.slice(0, caret);
  const open = before.lastIndexOf('{{');
  const close = before.lastIndexOf('}}');
  if (open === -1 || close > open) return null;
  const inside = before.slice(open + 2);
  const pipeAt = inside.lastIndexOf('|');
  const kind = pipeAt > -1 && inside[pipeAt - 1] !== '|' ? 'pipe' : 'var';
  const token = (kind === 'pipe' ? inside.slice(pipeAt + 1) : inside).trimStart().replace(/^.*[\s(,!+\-*/<>=&]/, '');
  return { token, kind };
}

/** The value after accepting a completion at `caret`, and where the caret goes. */
export function applyCompletion(value: string, caret: number, token: string, item: Completion): { value: string; caret: number } {
  const start = caret - token.length;
  const after = value.slice(caret);
  const closed = /^[^{]*\}\}/.test(after);
  const insert = item.insert + (item.kind === 'fn' || closed ? '' : item.kind === 'pipe' ? ' }}' : '}}');
  const next = value.slice(0, start) + insert + after;
  return { value: next, caret: start + insert.length };
}

/* --------------------------------- masking --------------------------------- */

export const MASK = '•••• personal data';

/**
 * Masks the host's sensitive paths (`form.phone`) in data keyed by step ID.
 * `form.` names the form trigger, whatever its ID.
 */
export function maskPaths<T>(data: T, paths: readonly string[] | undefined, def: WorkflowDefinition, mask = MASK): T {
  if (!paths?.length || !data || typeof data !== 'object') return data;
  const formId = def.nodes.find((n) => n.type === 'trigger.form')?.id;
  const out = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
  for (const raw of paths) {
    const parts = String(raw).split('.');
    if (parts[0] === 'form' && formId && !(parts[0] in out)) parts[0] = formId;
    let cur: unknown = out;
    for (let i = 0; i < parts.length - 1; i++) {
      cur = (cur as Record<string, unknown> | undefined)?.[parts[i]];
      if (!cur || typeof cur !== 'object') break;
    }
    const last = parts[parts.length - 1];
    if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, last)) (cur as Record<string, unknown>)[last] = mask;
  }
  return out as T;
}

/* --------------------------- conditions as one expression --------------------------- */

const FN_OPS: Partial<Record<OperatorId, string>> = {
  contains: 'contains',
  notContains: '!contains',
  startsWith: 'startsWith',
  endsWith: 'endsWith',
  empty: 'isEmpty',
  notEmpty: '!isEmpty',
};

const bare = (s: string) => s.trim().replace(/^\{\{\s*|\s*\}\}$/g, '');
const operand = (s: unknown): string => {
  const t = String(s ?? '').trim();
  if (/^\{\{[^{}]+\}\}$/.test(t)) return bare(t);
  if (/^-?\d+(\.\d+)?$/.test(t)) return t;
  return JSON.stringify(t);
};

/** The rows as one expression: `form.score >= 70 && contains(form.company, "Labs")`. */
export function conditionsToExpression(settings: Record<string, unknown>): string {
  const rows = (Array.isArray(settings.conditions) ? (settings.conditions as Condition[]) : []).filter((c) => c && String(c.left ?? '').trim());
  return rows
    .map((c) => {
      const op = OPERATORS.find((o) => o.id === c.op) ?? OPERATORS[0];
      const l = operand(c.left);
      if (op.symbol) return `${l} ${op.symbol} ${operand(c.right)}`;
      const fn = FN_OPS[op.id] ?? op.id;
      const neg = fn.startsWith('!');
      return `${neg ? '!' : ''}${neg ? fn.slice(1) : fn}(${l}${op.unary ? '' : `, ${operand(c.right)}`})`;
    })
    .join(settings.logic === 'any' ? ' || ' : ' && ');
}

function splitTop(source: string, sep: string): string[] {
  const out: string[] = [];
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
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (depth === 0 && source.startsWith(sep, i)) {
      out.push(source.slice(start, i));
      start = i + sep.length;
      i += sep.length - 1;
    }
  }
  out.push(source.slice(start));
  return out.map((s) => s.trim());
}

const unquote = (s: string): string => {
  const t = s.trim();
  if (/^"(?:[^"\\]|\\.)*"$/.test(t)) {
    try {
      return JSON.parse(t) as string;
    } catch {
      return t.slice(1, -1);
    }
  }
  if (/^'[^']*'$/.test(t)) return t.slice(1, -1);
  if (/^-?\d+(\.\d+)?$/.test(t) || t === 'true' || t === 'false' || t === 'null') return t;
  return `{{${t}}}`;
};

export type ExpressionRows =
  | { ok: true; logic: 'all' | 'any'; conditions: Condition[] }
  | { ok: false; reason: 'syntax' | 'mixed' | 'row'; detail: string };

/** One expression back as rows, when the rows can show it. */
export function expressionToConditions(expression: string): ExpressionRows {
  const src = expression.trim();
  if (!src) return { ok: true, logic: 'all', conditions: [{ left: '', op: 'eq', right: '' }] };
  const issue = expressionIssues(src)[0];
  if (issue) return { ok: false, reason: 'syntax', detail: issue.message };
  const ands = splitTop(src, '&&');
  const ors = splitTop(src, '||');
  if (ands.length > 1 && ors.length > 1) return { ok: false, reason: 'mixed', detail: src };
  const any = ors.length > 1;
  const conditions: Condition[] = [];
  for (const part of any ? ors : ands) {
    const fn = /^(!?)\s*(contains|startsWith|endsWith|isEmpty)\((.*)\)$/.exec(part);
    if (fn) {
      const args = splitTop(fn[3], ',');
      const neg = fn[1] === '!';
      const name = fn[2];
      const op: OperatorId | null =
        name === 'contains' ? (neg ? 'notContains' : 'contains') : name === 'isEmpty' ? (neg ? 'notEmpty' : 'empty') : neg ? null : (name as OperatorId);
      if (!op) return { ok: false, reason: 'row', detail: part };
      conditions.push({ left: unquote(args[0] ?? ''), op, right: args[1] !== undefined ? unquote(args[1]) : '' });
      continue;
    }
    const cmp = /^(.+?)\s*(==|!=|>=|<=|>|<)\s*(.+)$/.exec(part);
    const op = cmp && OPERATORS.find((o) => o.symbol === cmp[2]);
    if (!cmp || !op) return { ok: false, reason: 'row', detail: part };
    conditions.push({ left: unquote(cmp[1]), op: op.id, right: unquote(cmp[3]) });
  }
  return { ok: true, logic: any ? 'any' : 'all', conditions };
}
