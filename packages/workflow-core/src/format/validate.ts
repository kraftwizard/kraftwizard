/**
 * `validate()`: every problem in a definition, as structured issues
 * the editor, the runtime and a host's LLM all read the same way.
 * The runtime refuses a definition with any error before anything runs
 *; warnings don't stop it.
 */
import { isFeature } from './features';
import { calendarProblems } from './calendar';
import { flowProblems } from './flow';
import { testCaseProblems } from './test-cases';
import { decisionFormProblems } from '../steps/decision-form';
import { addedFunctionNames, builtInFunctionNames, functionNames, parse, parseTemplate, splitPipeline, templateIssues, templatePaths, workflowFunctions } from '@kraftwizard/expressions';
import { FormatVersionError, migrate } from './migrate';
import { parseCron, isTimeZone } from './cron';
import { indexGraph, descendants, ancestors, topoOrder, isLoopType, loopBody, loopOf, portOf } from './graph';
import type { IssueCode, IssueLevel, ValidationIssue, ValidationResult, WorkflowDefinition, WorkflowNode } from './types';
import { createStepRegistry, type StepRegistry } from '../steps/registry';
import { portsOf, type SettingsField, type StepManifest } from '../steps/types';
import { isOperator, OPERATORS } from '../steps/conditions';
import { parseErrorCheck } from '../steps/error-check';

/** Names the runtime puts in every expression's scope; no step may take them. */
export const RESERVED_NAMESPACES = ['vars', 'run', 'env', 'secrets', 'item', 'index'] as const;

/** Ports reserved for later features: an `error` output on every step. */
export const RESERVED_PORTS = ['error'] as const;

/** A step ID: an identifier, so `{{id.path}}` can read it. */
export const STEP_ID = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

const RESERVED_IDS = new Set<string>([...RESERVED_NAMESPACES, ...builtInFunctionNames, ...Object.keys(workflowFunctions)]);
/**
 * Functions added to expressions after the first release. A step may already have
 * one's name, so it isn't refused: the step wins in its workflow's expressions, and the function is
 * out of reach there (`id.shadowsFunction`). New step IDs avoid every function's name.
 */
const SHADOWABLE = new Set<string>(addedFunctionNames.filter((name) => !RESERVED_IDS.has(name)));
const ALL_FUNCTIONS = [...new Set([...functionNames, ...Object.keys(workflowFunctions)])];

/** Options for {@link validate}: the step manifests to check against and the steps this tenant may use. */
export interface ValidateOptions {
  /** Step manifests. Defaults to the built-ins. */
  registry?: StepRegistry;
  /** Step types or groups this tenant may use. `null` allows all. */
  allowedSteps?: readonly string[] | null;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isEmpty = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);
const hasTemplate = (v: unknown) => typeof v === 'string' && v.includes('{{');

let defaultRegistry: StepRegistry | undefined;

/**
 * Every problem in a definition, as structured issues. Migrates a
 * copy first, so older formats validate too.
 */
export function validate(input: unknown, options: ValidateOptions = {}): ValidationResult {
  const registry = options.registry ?? (defaultRegistry ??= createStepRegistry());
  const issues: ValidationIssue[] = [];
  const add = (code: IssueCode, message: string, at: Partial<ValidationIssue> = {}, level: IssueLevel = 'error') =>
    issues.push({ code, level, message, ...at });

  let def: WorkflowDefinition;
  try {
    def = migrate(input, registry).definition;
  } catch (e) {
    if (e instanceof FormatVersionError) {
      add('format.version', e.message, { path: '/schemaVersion' });
      return finish(issues);
    }
    throw e;
  }
  if (!isObject(input)) {
    add('format.shape', 'A workflow is a JSON object with nodes and edges', { path: '' });
    return finish(issues);
  }

  /* ---- shape ---- */
  if (typeof def.id !== 'string' || !def.id.trim()) add('format.shape', 'The workflow needs an id', { path: '/id' });
  if (typeof def.name !== 'string') add('format.shape', 'The workflow needs a name', { path: '/name' });
  if (def.version !== undefined && (!Number.isInteger(def.version) || def.version < 1)) {
    add('format.shape', 'version is a whole number from 1', { path: '/version' });
  }
  checkSettings(def, add);
  checkLayout(def, add);
  // Saved test cases (TST-13): warnings, since a run never reads them.
  if (def.tests !== undefined) {
    const ids = new Set(Array.isArray(def.nodes) ? def.nodes.map((n) => n?.id) : []);
    for (const [path, m] of testCaseProblems(def.tests, ids)) add('tests.invalid', m, { path: `/tests${path}` }, 'warning');
  }
  // Features added after v1: refuse what this runtime doesn't know, rather than run it wrongly.
  if (def.requires !== undefined && (!Array.isArray(def.requires) || def.requires.some((f) => typeof f !== 'string'))) add('format.shape', '`requires` is a list of feature names', { path: '/requires' });
  else for (const f of def.requires ?? []) if (!isFeature(f)) add('feature.unsupported', `This workflow needs the “${f}” feature, which this runtime doesn’t have — upgrade @kraftwizard/workflow-core`, { path: '/requires' });
  // Without the lists there is nothing more to check; say so rather than crash.
  if (!Array.isArray(def.nodes)) add('format.shape', 'The workflow needs a list of nodes', { path: '/nodes' });
  if (!Array.isArray(def.edges)) add('format.shape', 'The workflow needs a list of edges', { path: '/edges' });
  if (!Array.isArray(def.nodes) || !Array.isArray(def.edges)) return finish(issues);

  const nodes: WorkflowNode[] = [];
  const seenIds = new Set<string>();
  def.nodes.forEach((n, i) => {
    const path = `/nodes/${i}`;
    if (!isObject(n) || typeof n.id !== 'string' || typeof n.type !== 'string') {
      add('format.shape', 'Each step needs an id and a type', { path });
      return;
    }
    if (!STEP_ID.test(n.id)) add('id.invalid', `“${n.id}” can’t be a step ID — use letters, digits and _, starting with a letter`, { nodeId: n.id, path: `${path}/id` });
    else if (RESERVED_IDS.has(n.id)) add('id.reserved', `“${n.id}” is reserved — rename the step’s ID`, { nodeId: n.id, path: `${path}/id` });
    else if (SHADOWABLE.has(n.id)) add('id.shadowsFunction', `This step’s ID hides the function ${n.id}() in this workflow’s expressions — rename the step to use it`, { nodeId: n.id, path: `${path}/id` }, 'warning');
    if (seenIds.has(n.id)) {
      add('id.duplicate', `Two steps have the ID “${n.id}”`, { nodeId: n.id, path: `${path}/id` });
      return;
    }
    seenIds.add(n.id);
    if (!isObject(n.settings)) add('format.shape', 'A step’s settings are an object', { nodeId: n.id, path: `${path}/settings` });
    nodes.push(n);
  });
  const nodeIndex = new Map(def.nodes.map((n, i) => [n, i]));

  const index = indexGraph({ nodes, edges: def.edges });
  const manifestOf = (n: WorkflowNode) => registry.get(n.type);
  const isTrigger = (n: WorkflowNode | undefined) => !!n && !!manifestOf(n)?.trigger;

  /* ---- triggers and step types ---- */
  const triggers = nodes.filter(isTrigger);
  if (!triggers.length) add('trigger.none', 'Add a trigger to start the workflow');
  triggers.slice(1).forEach((t) => add('trigger.many', 'A workflow has one trigger — remove this one or the other', { nodeId: t.id }));
  const allowed = options.allowedSteps ? registry.allowedTypes(options.allowedSteps) : null;

  /* ---- edges ---- */
  const seenEdgeIds = new Set<string>();
  const seenLinks = new Set<string>();
  const byPort = new Map<string, number>();
  def.edges.forEach((e, i) => {
    const path = `/edges/${i}`;
    if (!isObject(e) || typeof e.from !== 'string' || typeof e.to !== 'string') {
      add('format.shape', 'Each connection needs from and to', { path });
      return;
    }
    if (typeof e.id !== 'string' || seenEdgeIds.has(e.id)) add('edge.duplicate', `Two connections have the ID “${e.id}”`, { edgeId: e.id, path: `${path}/id` });
    seenEdgeIds.add(e.id);
    const from = index.byId.get(e.from);
    const to = index.byId.get(e.to);
    if (!from || !to) {
      add('edge.dangling', `A connection points to a step that doesn’t exist (${!from ? e.from : e.to})`, { edgeId: e.id, path });
      return;
    }
    if (e.from === e.to) add('edge.self', 'A step can’t connect to itself', { nodeId: e.from, edgeId: e.id, path });
    if (isTrigger(to)) add('edge.toTrigger', 'Nothing can run before the trigger', { nodeId: to.id, edgeId: e.id, path });
    const port = portOf(e);
    const link = `${e.from}\u0000${port}\u0000${e.to}`;
    if (seenLinks.has(link)) add('edge.duplicate', 'The same connection is there twice', { nodeId: e.from, edgeId: e.id, path });
    seenLinks.add(link);
    const m = manifestOf(from);
    if (m) {
      if (port === 'error') {
        // Any step but a trigger can have an error output (RUN-30).
        if (m.trigger) add('edge.port', 'A trigger has no error output', { nodeId: from.id, edgeId: e.id, path: `${path}/port` });
        // A step with no outputs finishes the run (FLW-05): nothing follows it, not even on error.
        else if (!portsOf(m, from.settings).length) add('edge.fromEnd', `Nothing can follow ${m.label}: it finishes the run`, { nodeId: from.id, edgeId: e.id, path: `${path}/port` });
      } else if (!portsOf(m, from.settings).some((p) => p.id === port)) {
        add('edge.port', `Connected from an output “${from.name || from.id}” doesn’t have (${port})`, { nodeId: from.id, edgeId: e.id, path: `${path}/port` });
      }
    }
    const key = `${e.from}\u0000${port}`;
    byPort.set(key, (byPort.get(key) ?? 0) + 1);
  });

  /* ---- graph ---- */
  const order = topoOrder({ nodes, edges: def.edges }, index);
  const inCycle = new Set(nodes.map((n) => n.id).filter((id) => !order.includes(id)));
  const reachable = triggers.length ? descendants({ nodes, edges: def.edges }, triggers[0].id, index) : new Set<string>();
  const loops = nodes.filter((n) => isLoopType(n.type));
  const bodies = new Map(loops.map((l) => [l.id, loopBody({ nodes, edges: def.edges }, l.id, index)]));

  // Two or more connections from one output run in parallel (FLW-14) — but not inside a loop's body yet.
  byPort.forEach((count, key) => {
    const [fromId, port] = key.split('\u0000');
    if (count < 2) return;
    const inBody = [...bodies].some(([loopId, body]) => body.has(fromId) || (loopId === fromId && port === 'each'));
    if (inBody) add('parallel.loop', 'Parallel branches inside a loop come in a later release — connect this output to one step', { nodeId: fromId });
  });

  // Parallel branches meet only at a Merge (G-08): any other step where two of them arrive would run once for each.
  const joinedAt = new Set<string>();
  byPort.forEach((count, key) => {
    if (count < 2) return;
    const [fromId, port] = key.split('\u0000');
    const fork = def.edges.filter((e) => e.from === fromId && portOf(e) === port && index.byId.has(e.to));
    // Which of the fork's connections can reach each step.
    const origins = new Map<string, Set<number>>();
    fork.forEach((e, i) => {
      for (const id of [e.to, ...descendants({ nodes, edges: def.edges }, e.to, index)]) {
        if (!origins.has(id)) origins.set(id, new Set());
        origins.get(id)!.add(i);
      }
    });
    for (const n of nodes) {
      if (n.type === 'logic.merge' || joinedAt.has(n.id) || inCycle.has(n.id)) continue;
      const arriving = def.edges
        .filter((e) => e.to === n.id && index.byId.has(e.from))
        .map((e) => (e.from === fromId ? (portOf(e) === port ? new Set([fork.indexOf(e)]) : new Set<number>()) : (origins.get(e.from) ?? new Set<number>())))
        .filter((o) => o.size);
      // Two arrivals from branches no Merge has joined: each can bring the run here.
      if (arriving.some((a, i) => arriving.slice(i + 1).some((b) => ![...a].some((x) => b.has(x))))) {
        joinedAt.add(n.id);
        add('parallel.join', `Parallel branches meet at “${n.name || n.id}”, so it would run once for each — join them with a Merge first`, { nodeId: n.id });
      }
    }
  });

  // A step named after a function added since the first release hides it in this workflow's expressions (MAP-03, MAP-04).
  const ids = new Set(nodes.map((n) => n.id));
  const functions = ALL_FUNCTIONS.filter((name) => !ids.has(name));
  for (const n of nodes) {
    const m = manifestOf(n);
    const at = { nodeId: n.id, path: `/nodes/${nodeIndex.get(n)}` };
    if (!m) {
      add('step.unknown', `Unknown step type “${n.type}”`, at);
      continue;
    }
    if ((n.typeVersion ?? 1) > m.version) add('step.version', `This step was saved by a newer version of “${m.label}” — upgrade the runtime`, at);
    if (allowed && !allowed.has(n.type)) add('step.notAllowed', `“${m.label}” isn’t available in this workspace`, at);
    if (inCycle.has(n.id)) add('graph.cycle', 'Steps loop back on themselves — remove one connection', at);
    if (!m.trigger && triggers.length && !reachable.has(n.id)) add('graph.unreachable', 'Not connected to the trigger', at);

    checkStepSettings(n, m, at.path, add, functions);
    checkSecrets(n, m, at.path, add);
    checkFeatures(n, at, add);

    // Answering the caller with a step's output (RUN-24): one step that runs once, after the trigger.
    if (n.type === 'trigger.webhook' && n.settings?.respond === 'step') {
      const target = String(n.settings.respondStep ?? '');
      const atStep = { ...at, field: 'respondStep' };
      if (!target) add('field.required', 'Choose the step whose output answers the caller', atStep);
      else if (!index.byId.has(target) || target === n.id) add('respond.step', `“${target}” isn’t a step of this workflow`, atStep);
      else if (!reachable.has(target)) add('respond.step', 'The step that answers the caller isn’t connected to the trigger', atStep);
      else if ([...bodies.values()].some((b) => b.has(target))) add('respond.step', 'The step that answers the caller is inside a loop, so it runs more than once', atStep);
    }

    // Loops (FLW-06, FLW-16).
    if (isLoopType(n.type)) {
      if (!(index.out.get(n.id) ?? []).some((e) => e.port === 'each')) add('loop.body', `Connect ${n.type === 'logic.while' ? 'Repeat' : 'Each item'} to the steps to repeat`, at);
      for (const id of bodies.get(n.id) ?? []) {
        if (isLoopType(index.byId.get(id)?.type)) add('loop.nested', 'A loop inside another comes in a later release', { nodeId: id });
      }
    }

    // References (MAP-10).
    if (reachable.has(n.id) || m.trigger) checkReferences(n, m, { nodes, edges: def.edges }, index, at.path, add);

    // Branches with nothing connected.
    const ports = portsOf(m, n.settings);
    if (reachable.has(n.id) && ports.length > 1) {
      const used = new Set((index.out.get(n.id) ?? []).map(portOf));
      const free = ports.filter((p) => !used.has(p.id) && p.id !== 'default');
      if (n.type === 'logic.if' && free.length === 2) add('branch.none', 'Neither branch is connected', at, 'warning');
      if ((n.type === 'approval.request' || n.type === 'logic.waitForEvent') && free.length) {
        add('branch.open', `${free.map((p) => p.label).join(' and ')} ${free.length === 1 ? 'isn’t' : 'aren’t'} connected — those runs end there`, at, 'warning');
      }
    }
  }
  return finish(issues);
}

function finish(issues: ValidationIssue[]): ValidationResult {
  issues.sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
  return { ok: !issues.some((i) => i.level === 'error'), issues };
}

type Add = (code: IssueCode, message: string, at?: Partial<ValidationIssue>, level?: IssueLevel) => void;

function checkSettings(def: WorkflowDefinition, add: Add): void {
  const s = def.settings;
  if (s === undefined) return;
  if (!isObject(s)) {
    add('format.shape', 'settings is an object', { path: '/settings' });
    return;
  }
  if (s.timezone !== undefined && (typeof s.timezone !== 'string' || !isTimeZone(s.timezone))) {
    add('field.option', `“${String(s.timezone)}” isn’t a time zone`, { path: '/settings/timezone' });
  }
  const retries = s.retries;
  if (retries !== undefined && !(typeof retries === 'number' && Number.isInteger(retries) && retries >= 0 && retries <= 10)) {
    add('field.range', 'Default retries is a whole number from 0 to 10', { path: '/settings/retries' });
  }
  const errorPath = s.errorPath;
  if (errorPath !== undefined && !(isObject(errorPath) && typeof errorPath.workflowId === 'string' && errorPath.workflowId)) {
    add('format.shape', 'errorPath names the workflow to run: { workflowId }', { path: '/settings/errorPath' });
  }
  if (s.calendar !== undefined) for (const p of calendarProblems(s.calendar)) add('calendar.invalid', p, { path: '/settings/calendar' });
  if (s.flow !== undefined) for (const [path, p] of flowProblems(s.flow)) add('flow.invalid', p, { path: `/settings/flow${path}` });
  const limits = isObject(s.limits) ? s.limits : {};
  for (const key of ['activeSeconds', 'totalSeconds'] as const) {
    const v = limits[key];
    if (v !== undefined && !(typeof v === 'number' && v > 0)) add('field.range', `${key} is a number of seconds above 0`, { path: `/settings/limits/${key}` });
  }
}

const COLORS = ['yellow', 'blue', 'green', 'pink', 'gray'];

/** Notes and groups: warnings only, since the runtime ignores them. */
function checkLayout(def: WorkflowDefinition, add: Add): void {
  const l = def.layout as unknown;
  if (l === undefined) return;
  const warn = (message: string, path: string) => add('layout.invalid', message, { path }, 'warning');
  if (!isObject(l)) return warn('layout holds notes and groups', '/layout');
  const ids = new Set(Array.isArray(def.nodes) ? def.nodes.map((n) => n?.id) : []);
  const seen = new Set<string>();
  const each = (key: 'notes' | 'groups', check: (v: Record<string, unknown>, path: string) => void) => {
    const list = l[key];
    if (list === undefined) return;
    if (!Array.isArray(list)) return warn(`layout.${key} is a list`, `/layout/${key}`);
    list.forEach((v, i) => {
      const path = `/layout/${key}/${i}`;
      if (!isObject(v) || typeof v.id !== 'string' || !v.id || seen.has(v.id)) return warn('Each note and group needs an ID of its own', path);
      seen.add(v.id);
      if (v.color !== undefined && !COLORS.includes(String(v.color))) warn(`The colour is one of ${COLORS.join(', ')}`, `${path}/color`);
      check(v, path);
    });
  };
  each('notes', (n, path) => {
    if (typeof n.text !== 'string') warn('A note’s text is text', `${path}/text`);
    if (typeof n.x !== 'number' || typeof n.y !== 'number') warn('A note needs a position', path);
  });
  each('groups', (g, path) => {
    if (typeof g.label !== 'string') warn('A group’s label is text', `${path}/label`);
    if (!Array.isArray(g.nodes)) warn('A group lists its steps', `${path}/nodes`);
    else for (const id of g.nodes) if (!ids.has(id as string)) warn(`The group frames “${String(id)}”, which isn’t a step`, `${path}/nodes`);
  });
}

/** Template-capable string values in a step's settings, with their field. */
function templateStrings(node: WorkflowNode, manifest: StepManifest): Array<[field: string, value: string]> {
  const out: Array<[string, string]> = [];
  for (const f of manifest.settings) {
    const v = node.settings?.[f.name];
    // A Switch's cases hold conditions of their own (FLW-02).
    const rows = f.type === 'conditions' && Array.isArray(v) ? v : f.type === 'cases' && Array.isArray(v) ? v.flatMap((c) => (isObject(c) && Array.isArray(c.conditions) ? c.conditions : [])) : null;
    if (rows) {
      for (const row of rows) {
        if (!isObject(row)) continue;
        if (typeof row.left === 'string') out.push([f.name, row.left]);
        if (typeof row.right === 'string') out.push([f.name, row.right]);
      }
    } else if (typeof v === 'string' && acceptsTemplates(f)) out.push([f.name, v]);
  }
  return out;
}

const acceptsTemplates = (f: SettingsField) =>
  f.template ?? ['text', 'textarea', 'code', 'number'].includes(f.type);

/** The settings a Switch uses to match: its value and value cases, or its condition cases. */
const SWITCH_MODES: Record<string, string[]> = { value: ['value', 'cases'], conditions: ['rules'] };

function checkStepSettings(n: WorkflowNode, m: StepManifest, path: string, add: Add, functions: readonly string[]): void {
  const settings = isObject(n.settings) ? n.settings : {};
  const switchUses = n.type === 'logic.switch' ? SWITCH_MODES[settings.mode === 'conditions' ? 'conditions' : 'value'] : null;
  for (const f of m.settings) {
    const v = settings[f.name];
    const at = { nodeId: n.id, field: f.name, path: `${path}/settings/${f.name}` };
    const label = f.props.label;
    // The other mode's settings are kept, but unused and unchecked.
    if (switchUses && Object.values(SWITCH_MODES).flat().includes(f.name) && !switchUses.includes(f.name)) continue;
    if (f.props.required || (switchUses && f.name === 'rules')) {
      const missing =
        f.type === 'conditions'
          ? !(Array.isArray(v) && v.some((c) => isObject(c) && !isEmpty(c.left)))
          : isEmpty(v) && v !== false && v !== 0;
      if (missing) {
        add('field.required', f.type === 'cases' ? 'Add a case' : `${label} is required`, at);
        continue;
      }
    }
    if (v === undefined || v === null || v === '') continue;
    switch (f.type) {
      case 'number': {
        if (typeof v === 'string' && hasTemplate(v)) break;
        const num = typeof v === 'number' ? v : Number(v);
        if (!Number.isFinite(num)) add('field.type', `${label} must be a number`, at);
        else if ((f.props.min !== undefined && num < f.props.min) || (f.props.max !== undefined && num > f.props.max)) {
          add('field.range', `${label} must be between ${f.props.min ?? '−∞'} and ${f.props.max ?? '∞'}`, at);
        }
        break;
      }
      case 'switch':
        if (typeof v !== 'boolean') add('field.type', `${label} is on or off`, at);
        break;
      case 'select': {
        const options = (f.props.options ?? []).map((o) => (typeof o === 'string' ? o : o.value));
        // Options from a host data source are checked by the host, not here.
        if (options.length && !f.source && !options.includes(String(v))) add('field.option', `${label} must be one of ${options.join(', ')}`, at);
        if (f.name === 'timezone' && f.source === 'timezones' && typeof v === 'string' && !isTimeZone(v)) add('field.option', `“${v}” isn’t a time zone`, at);
        break;
      }
      case 'cron': {
        const r = parseCron(String(v));
        if (!r.ok) add('field.cron', r.error, at);
        break;
      }
      case 'conditions': {
        if (!Array.isArray(v)) {
          add('field.type', `${label} is a list of rows`, at);
          break;
        }
        checkRows(v, '', at, add);
        break;
      }
      case 'cases': {
        if (!Array.isArray(v)) {
          add('field.type', `${label} is a list of cases`, at);
          break;
        }
        v.forEach((c, i) => {
          const atCase = { ...at, path: `${at.path}/${i}` };
          if (!isObject(c) || typeof c.label !== 'string' || !c.label.trim()) add('field.required', `Case ${i + 1} needs a label`, atCase);
          const rows = isObject(c) && Array.isArray(c.conditions) ? c.conditions : [];
          if (!rows.some((r) => isObject(r) && !isEmpty(r.left))) add('field.required', `Case ${i + 1} needs a condition`, atCase);
          checkRows(rows, `Case ${i + 1}, `, { ...at, path: `${atCase.path}/conditions` }, add);
        });
        break;
      }
      default:
        if (['text', 'textarea', 'code'].includes(f.type) && typeof v !== 'string') add('field.type', `${label} is text`, at);
    }
  }
  // Condition operands are templates too: `{{score.value}}` and `70` (MAP-11).
  for (const [field, value] of templateStrings(n, m)) {
    for (const t of templateIssues(value, { functions })) add(t.code, t.message, { nodeId: n.id, field, path: `${path}/settings/${field}` });
  }
}

/** Each condition row's comparison is a known operator. */
function checkRows(rows: unknown[], prefix: string, at: Partial<ValidationIssue> & { path: string }, add: Add): void {
  rows.forEach((row, i) => {
    if (!isObject(row) || !isOperator(row.op)) add('field.option', `${prefix}${prefix ? 'row' : 'Row'} ${i + 1}: the comparison must be one of ${OPERATORS.map((o) => o.id).join(', ')}`, { ...at, path: `${at.path}/${i}/op` });
  });
}

/* ---- secrets (G-16) ---- */

/**
 * Steps that would pass a secret to something able to rework it, or to save
 * it without knowing it is a secret, with why.
 */
const NO_SECRETS: Record<string, string> = {
  'code.run': 'the code could rework it into something redaction can’t find',
  'flow.subworkflow': 'the run it starts would save it as it is — that workflow can read {{secrets.NAME}} itself',
};

/** Fields other than conditions whose value a step compares, so which way it goes is worked out from it. */
const COMPARED: Record<string, readonly string[]> = { 'logic.switch': ['value'] };

/** Every string in a setting's value, however deep. */
function stringsIn(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => stringsIn(x, out));
  else if (isObject(v)) Object.values(v).forEach((x) => stringsIn(x, out));
  return out;
}

type Node = { type?: string; name?: unknown; computed?: boolean; object?: Node; property?: Node };

/** Whether an expression reads the `secrets` namespace anywhere; `vars.secrets` is a property, not the namespace. */
function readsSecrets(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false;
  const n = node as Node;
  if (n.type === 'Identifier') return n.name === 'secrets';
  if (n.type === 'MemberExpression') return readsSecrets(n.object) || (!!n.computed && readsSecrets(n.property));
  return Object.values(n).some((v) => (Array.isArray(v) ? v.some(readsSecrets) : readsSecrets(v)));
}

/** `secrets.NAME` and nothing else: its name, or null. */
function wholeSecret(node: unknown): string | null {
  const n = node as Node;
  return n?.type === 'MemberExpression' && !n.computed && n.object?.type === 'Identifier' && n.object.name === 'secrets' && n.property?.type === 'Identifier' ? String(n.property.name) : null;
}

/** The name of the first `secrets.NAME` anywhere in an expression, for messages. */
function firstSecret(node: unknown): string | null {
  if (!node || typeof node !== 'object') return null;
  const name = wholeSecret(node);
  if (name) return name;
  for (const v of Object.values(node)) {
    for (const x of Array.isArray(v) ? v : [v]) {
      const found = firstSecret(x);
      if (found) return found;
    }
  }
  return null;
}

/**
 * The secrets a template reads, each with whether it is read whole — as
 * `{{secrets.NAME}}`, with no function, pipe, operator, property or index.
 * Broken templates are left to `templateIssues`.
 */
function secretUses(text: string): Array<{ name: string | null; whole: boolean }> {
  if (!text.includes('secrets') || !text.includes('{{')) return [];
  const out: Array<{ name: string | null; whole: boolean }> = [];
  let parts: ReturnType<typeof parseTemplate>;
  try {
    parts = parseTemplate(text);
  } catch {
    return [];
  }
  for (const part of parts) {
    if (part.kind !== 'expression' || !part.source.includes('secrets')) continue;
    try {
      const { expression, pipes } = splitPipeline(part.source);
      const asts = [expression, ...pipes.flatMap((p) => p.args)].map((s) => parse(s));
      if (!asts.some(readsSecrets)) continue;
      const whole = !!wholeSecret(asts[0]) && !pipes.length;
      out.push({ name: asts.map(firstSecret).find(Boolean) ?? null, whole });
    } catch {
      continue;
    }
  }
  return out;
}

/**
 * Secrets are used only whole, as text. Redaction finds a
 * secret's own text; anything worked out from it — by a function, a pipe, an
 * operator, a comparison, a number, Run code — isn't that text, so it would
 * be saved and shown in the clear.
 */
function checkSecrets(n: WorkflowNode, m: StepManifest, path: string, add: Add): void {
  const settings = isObject(n.settings) ? n.settings : {};
  for (const [field, value] of Object.entries(settings)) {
    const f = m.settings.find((x) => x.name === field);
    const at = { nodeId: n.id, field, path: `${path}/settings/${field}` };
    const uses = stringsIn(value).flatMap(secretUses);
    if (!uses.length) continue;
    const derived = uses.find((u) => !u.whole);
    if (derived) {
      add('secret.use', `Use a secret only whole, as {{secrets.${derived.name ?? 'NAME'}}}: a value worked out from it — by a function, pipe, operator, or part of it — isn’t redacted`, at);
    } else if (NO_SECRETS[n.type]) {
      add('secret.use', `A secret can’t be used in ${m.label}: ${NO_SECRETS[n.type]}`, at);
    } else if (f?.type === 'conditions' || f?.type === 'cases' || COMPARED[n.type]?.includes(field)) {
      add('secret.use', 'A secret can’t be compared: which way the step goes would be worked out from it, and isn’t redacted', at);
    } else if (f?.type === 'number') {
      add('secret.use', `${f.props.label} can’t be a secret: the number would be worked out from it, and isn’t redacted`, at);
    }
  }
}

function checkFeatures(n: WorkflowNode, at: Partial<ValidationIssue>, add: Add): void {
  const s = isObject(n.settings) ? n.settings : {};
  if (n.type === 'http.request' && s.errorWhen && !parseErrorCheck(String(s.errorWhen))) {
    add('field.type', 'Fail when the body says is a field of the body, optionally = or != a value, such as ok = false', { ...at, field: 'errorWhen' });
  }
  if (n.type === 'flow.subworkflow' && s.version != null && s.version !== '' && !/^(active|[1-9]\d*)$/.test(String(s.version).trim())) {
    add('field.type', 'Version is “active” or a version number', { ...at, field: 'version' });
  }
  // Approval rules (FLW-12).
  if (n.type === 'approval.request') {
    const count = new Set([s.approver, ...String(s.approvers ?? '').split('\n')].map((a) => String(a ?? '').trim()).filter(Boolean)).size;
    if (s.rule === 'count' && Number(s.required ?? 2) > count) add('approval.rule', `Approvals needed is ${Number(s.required ?? 2)}, but there ${count === 1 ? 'is 1 approver' : `are ${count} approvers`}`, { ...at, field: 'required' });
    if (s.escalateAfter != null && s.escalateAfter !== '' && !String(s.escalateTo ?? '').trim()) add('field.required', 'Escalate to is required to escalate', { ...at, field: 'escalateTo' });
  }
  if (n.type === 'approval.request' && s.form !== undefined && s.form !== null) {
    for (const problem of decisionFormProblems(s.form)) add('approval.form', problem, { ...at, field: 'form' });
  }
  // A manual start's input form (CAT-04): the same shape as a decision form.
  if (n.type === 'trigger.manual' && s.form != null) {
    for (const problem of decisionFormProblems(s.form)) add('trigger.form', problem.replace('decision form', 'input form'), { ...at, field: 'form' });
  }
}

function checkReferences(
  n: WorkflowNode,
  m: StepManifest,
  def: Pick<WorkflowDefinition, 'nodes' | 'edges'>,
  index: ReturnType<typeof indexGraph>,
  path: string,
  add: Add
): void {
  const before = ancestors(def, n.id, index);
  const loop = loopOf(def, n.id, index);
  // A For each has an item and its index; a Repeat has only the pass's index.
  // A Repeat's own conditions read {{index}} as the passes run so far.
  const loopNames = !loop ? (n.type === 'logic.while' ? ['index'] : []) : index.byId.get(loop)?.type === 'logic.loop' ? ['item', 'index'] : ['index'];
  // A Repeat's conditions also read its body's outputs from the last pass (empty before the first).
  const body = n.type === 'logic.while' ? loopBody(def, n.id, index) : [];
  const roots = new Set<string>([...before, ...body, 'vars', 'run', 'env', 'secrets', ...loopNames]);
  const reported = new Set<string>();
  for (const [field, value] of templateStrings(n, m)) {
    const paths = value.includes('{{') ? templatePaths(value) : [];
    for (const p of paths) {
      const root = p.split('.')[0];
      if (roots.has(root) || reported.has(root)) continue;
      reported.add(root);
      const at = { nodeId: n.id, field, path: `${path}/settings/${field}` };
      if (root === 'item' || root === 'index') add('ref.loop', root === 'item' && loop ? '{{item}} only exists inside a For each; a Repeat has {{index}}' : `{{${root}}} only exists inside a For each or a Repeat`, at);
      else if (index.byId.has(root)) add('ref.order', `Uses {{${root}…}}, but “${index.byId.get(root)!.name || root}” doesn’t run before this step`, at);
      else add('ref.unknown', `Uses {{${root}…}}, which isn’t a step or a namespace`, at);
    }
  }
}

