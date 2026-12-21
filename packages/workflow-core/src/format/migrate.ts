/**
 * Format migrations.
 *
 * `migrate()` is pure and idempotent: it never changes its input, and
 * migrating its own output changes nothing. Data it doesn't know about —
 * host `meta`, fields from newer releases — is kept.
 */
import { featuresUsed } from './features';
import { SCHEMA_VERSION, type WorkflowDefinition, type WorkflowEdge, type WorkflowNode } from './types';
import { createStepRegistry, type StepRegistry } from '../steps/registry';
import { portsOf } from '../steps/types';

/** What {@link migrate} returns: the migrated definition and what changed. */
export interface MigrateResult {
  definition: WorkflowDefinition;
  /** What changed, in words, for the person whose workflow it is. */
  changes: string[];
  /** The `schemaVersion` the input had (0 when it had none). */
  fromVersion: number;
}

/** A definition written for a newer format than this package knows. */
export class FormatVersionError extends Error {
  readonly code = 'format.version';
  constructor(readonly found: number) {
    super(`This workflow uses format version ${found}, but this package understands up to ${SCHEMA_VERSION} — upgrade @kraftwizard/workflow-core`);
    this.name = 'FormatVersionError';
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

let defaultRegistry: StepRegistry | undefined;

/**
 * Bring a definition up to {@link SCHEMA_VERSION}.
 *
 * @param registry step manifests, for step-level migrations and ports.
 *   Defaults to the built-ins.
 * @throws {FormatVersionError} for a definition newer than this package.
 */
export function migrate(input: unknown, registry?: StepRegistry): MigrateResult {
  const reg = registry ?? (defaultRegistry ??= createStepRegistry());
  const def = (isObject(input) ? clone(input) : {}) as Record<string, unknown>;
  const fromVersion = typeof def.schemaVersion === 'number' ? def.schemaVersion : 0;
  if (fromVersion > SCHEMA_VERSION) throw new FormatVersionError(fromVersion);
  const changes: string[] = [];

  if (fromVersion < 1) from0(def, changes, reg);
  def.schemaVersion = SCHEMA_VERSION;

  // Step-level migrations run at every load (GOV-06).
  // A shape problem (no node list) is validate()'s to report, not a crash here.
  for (const node of (Array.isArray(def.nodes) ? def.nodes : []) as WorkflowNode[]) {
    if (!isObject(node)) continue;
    const m = reg.get(node.type);
    const at = typeof node.typeVersion === 'number' ? node.typeVersion : 1;
    if (m && m.version > at && m.migrate) {
      node.settings = m.migrate(isObject(node.settings) ? node.settings : {}, at);
      node.typeVersion = m.version;
      changes.push(`${node.name || node.id}: settings updated for version ${m.version} of “${m.label}”`);
    }
  }
  // Declare the post-v1 features in use, so an older runtime refuses the definition.
  // A malformed `requires` is left for validate() to report.
  if (def.requires === undefined || Array.isArray(def.requires)) {
    const requires = [...new Set([...((def.requires as unknown[] | undefined) ?? []), ...featuresUsed(def)])].sort();
    if (requires.length) def.requires = requires;
    else delete def.requires;
  }
  return { definition: def as unknown as WorkflowDefinition, changes, fromVersion };
}

const RENAMED_VALUES: Record<string, Record<string, Record<string, string>>> = {
  'trigger.webhook': { auth: { 'HMAC signature': 'hmac', 'Header token': 'token', None: 'none' } },
  'flow.end': { status: { success: 'succeeded' } },
  'logic.merge': { mode: { 'with the branch that arrives': 'first' } },
  'ai.summarize': { length: { 'one sentence': 'sentence', 'short paragraph': 'paragraph', 'bullet points': 'bullets' } },
  'ai.classify': { output: { sentiment: 'label' } },
  'http.request': { auth: { bearer: 'none', apiKey: 'none', basic: 'none' } },
};

/**
 * Format 0: the prototype's shape, before `schemaVersion`. Edges had no
 * IDs; approvals, waits and loops had one output; a few settings took
 * display text as their value; workflow limits were text.
 */
function from0(def: Record<string, unknown>, changes: string[], reg: StepRegistry): void {
  changes.push(`Updated to format version ${SCHEMA_VERSION}`);
  if (!Array.isArray(def.nodes)) def.nodes = [];
  if (!Array.isArray(def.edges)) def.edges = [];
  if (typeof def.name !== 'string') def.name = 'Untitled workflow';
  if (typeof def.id !== 'string') def.id = 'wf_untitled';

  const nodes = (def.nodes as unknown[]).filter(isObject) as unknown as WorkflowNode[];
  def.nodes = nodes;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) {
    if (!isObject(n.settings)) n.settings = {};
    const renames = RENAMED_VALUES[n.type];
    for (const [key, map] of Object.entries(renames ?? {})) {
      const v = n.settings[key];
      if (typeof v === 'string' && map[v] !== undefined) {
        n.settings[key] = map[v];
        // Format 0 kept a key inline; the real format keeps it in a connection, which migration can't create.
        if (n.type === 'http.request') changes.push(`${n.name || n.id}: authentication set to none — add the key as a connection or a header`);
      }
    }
  }

  const edges = (def.edges as unknown[]).filter(isObject) as unknown as WorkflowEdge[];
  def.edges = edges;
  // Every ID already in use, so a new one never collides with a later edge's.
  const taken = new Set(edges.map((e) => e.id).filter((id): id is string => typeof id === 'string'));
  const seen = new Set<string>();
  let k = 0;
  for (const e of edges) {
    if (typeof e.id !== 'string' || seen.has(e.id)) {
      while (taken.has(`e${++k}`));
      e.id = `e${k}`;
      taken.add(e.id);
    }
    seen.add(e.id);
    const from = byId.get(e.from);
    const m = from && reg.get(from.type);
    if (!m || e.port) continue;
    const ports = portsOf(m, from!.settings);
    if (ports.length && !ports.some((p) => p.id === 'out')) {
      // Before format 1, approvals, waits and loops had a single output.
      e.port = ports[0].id;
      changes.push(`${from!.name || from!.id}: connected from its ${ports[0].label || ports[0].id} output`);
    }
  }

  const settings = isObject(def.settings) ? def.settings : undefined;
  if (settings) {
    if (typeof settings.runTimeout === 'string') {
      const m = /^(\d+)\s*(minute|hour)s?$/.exec(settings.runTimeout.trim());
      if (m) settings.limits = { ...(isObject(settings.limits) ? settings.limits : {}), activeSeconds: Number(m[1]) * (m[2] === 'hour' ? 3600 : 60) };
      else changes.push(`The run timeout “${settings.runTimeout}” wasn’t in minutes or hours, so the default applies`);
      delete settings.runTimeout;
    }
    if (typeof settings.errorPath === 'string') {
      if (settings.errorPath !== 'none') changes.push(`The “when a run fails” setting (${settings.errorPath}) was removed — choose a workflow to run instead`);
      delete settings.errorPath;
    }
  }
}
