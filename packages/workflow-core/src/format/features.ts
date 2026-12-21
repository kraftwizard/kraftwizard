/**
 * Features added to the format after v1. A definition lists the ones it uses
 * in `requires`, which {@link migrate} keeps up to date, and {@link validate}
 * refuses a definition that requires a feature this runtime doesn't know —
 * so an older runtime turns it away instead of running it wrongly. The
 * format only grows: a feature name is never reused or given another meaning.
 */
import type { WorkflowDefinition } from './types';

/** Every feature this runtime supports, with its label; its comment says what it adds. */
export const FEATURES = {
  /** An `error` output on any step. */
  errorOutputs: 'Error outputs',
  /** A decision form on Request approval. */
  approvalForms: 'Approval forms',
  /** Several approvers on Request approval, a rule for their votes, reminders and escalation. */
  approvalRules: 'Approval rules',
  /** A business calendar, and delays and timeouts counted in working hours or days. */
  businessCalendars: 'Business calendars',
  /** Parallel branches — two or more connections from one output — and Merge waiting for every branch. */
  parallelBranches: 'Parallel branches',
  /** Priority, throttles, debounce, batching and step limits in `settings.flow`. */
  flowControl: 'Flow control',
  /** A webhook that answers the caller with a step's output. */
  respondToCaller: 'Respond to the caller',
  /** The Run workflow step: another workflow as a step. */
  subworkflows: 'Sub-workflows',
  /** The Repeat step: while and until loops. */
  whileLoops: 'Repeat loops',
  /** The Call MCP tool step (`mcp.call`), which calls a tool on an MCP server. */
  mcpTools: 'MCP tools',
  /** An input form on Manual start, which a run's input must fit. */
  startForms: 'Start forms',
  /** A Switch whose cases are conditions rather than values. */
  switchConditions: 'Switch conditions',
  /** The HTTP request step's check of a 200's body for an error (`errorWhen`). */
  httpErrorChecks: 'HTTP error checks',
  /** The Run code step (`code.run`), run in the `./sandbox` entry's isolated interpreter. */
  customCode: 'Custom code',
} as const;

/** A feature's name, as `requires` lists it. */
export type Feature = keyof typeof FEATURES;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The post-v1 features a definition uses, sorted. Tolerates any shape. */
export function featuresUsed(def: Partial<WorkflowDefinition> | Record<string, unknown>): Feature[] {
  const used = new Set<Feature>();
  const edges = Array.isArray(def.edges) ? (def.edges as unknown[]) : [];
  const nodes = (Array.isArray(def.nodes) ? (def.nodes as unknown[]) : []).filter(isObject);
  /** Whether a step of `type` (of any type, for null) has settings that pass `test`. */
  const has = (type: string | null, test: (s: Record<string, unknown>) => unknown) => nodes.some((n) => (type === null || n.type === type) && isObject(n.settings) && !!test(n.settings));
  const step = (type: string) => nodes.some((n) => n.type === type);
  const set = (v: unknown) => v != null && v !== '' && v !== false;
  const working = (v: unknown) => v === 'workingHours' || v === 'workingDays';
  if (edges.some((e) => isObject(e) && e.port === 'error')) used.add('errorOutputs');
  if (has('approval.request', (s) => s.form != null)) used.add('approvalForms');
  if (step('logic.while')) used.add('whileLoops');
  if ((isObject(def.settings) && def.settings.calendar != null) || has(null, (s) => working(s.unit) || working(s.timeoutUnit))) used.add('businessCalendars');
  if (has('approval.request', (s) => (set(s.rule) && s.rule !== 'any') || ['approvers', 'remindEvery', 'escalateAfter', 'escalateTo'].some((k) => set(s[k])))) used.add('approvalRules');
  if (step('flow.subworkflow')) used.add('subworkflows');
  if (step('mcp.call')) used.add('mcpTools');
  if (step('code.run')) used.add('customCode');
  if (has('trigger.manual', (s) => s.form != null)) used.add('startForms');
  if (has('http.request', (s) => set(s.errorWhen))) used.add('httpErrorChecks');
  if (has('logic.switch', (s) => s.mode === 'conditions')) used.add('switchConditions');
  if (has('trigger.webhook', (s) => s.respond === 'step')) used.add('respondToCaller');
  if (isObject(def.settings) && isObject(def.settings.flow) && Object.keys(def.settings.flow).length) used.add('flowControl');
  const fromPort = edges.filter(isObject).map((e) => `${String(e.from)}\u0000${String(e.port ?? 'out')}`);
  if (new Set(fromPort).size < fromPort.length || has('logic.merge', (s) => s.mode === 'all')) used.add('parallelBranches');
  return [...used].sort();
}

/** Whether this runtime knows a feature name. */
export const isFeature = (name: string): name is Feature => Object.prototype.hasOwnProperty.call(FEATURES, name);
