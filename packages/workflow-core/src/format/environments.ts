/**
 * Environments and Git. A workflow moves from development to
 * staging to production as the same definition: `{{env.X}}` and
 * `{{secrets.X}}` resolve per environment by themselves, and `promote()`
 * swaps the one thing that doesn't — app connection IDs — so promotion needs
 * no hand edits. `toGitFiles()` and `fromGitFiles()` keep definitions in a
 * repository as stable, reviewable JSON, through a {@link GitAdapter}.
 */
import { migrate } from './migrate';
import { validate } from './validate';
import type { StepRegistry } from '../steps/registry';
import type { ValidationIssue, WorkflowDefinition } from './types';

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** What {@link promote} returns: the copy for the target environment, what it changed, and connections it couldn't map. */
export interface Promotion {
  definition: WorkflowDefinition;
  /** For people: one line per change. */
  changes: string[];
  /** Connection IDs the definition uses with no mapping: promoting it as is would point at the wrong environment's connection. */
  missing: string[];
}

/**
 * A copy of a definition for another environment: every step's
 * `connection` setting mapped through `connections` (source ID → target ID),
 * and any other exact setting values through `values`. Nothing else changes —
 * the version, the steps and their IDs stay — so the copy is the same
 * workflow, promoted. A connection with no mapping is listed in `missing`.
 */
export function promote(input: WorkflowDefinition, o: { connections?: Record<string, string>; values?: Record<string, string> } = {}): Promotion {
  const changes: string[] = [];
  const missing = new Set<string>();
  const nodes = input.nodes.map((n) => {
    const settings: Record<string, unknown> = { ...n.settings };
    for (const [k, v] of Object.entries(settings)) {
      if (typeof v !== 'string') continue;
      if (k === 'connection' && v) {
        const to = o.connections?.[v];
        if (to === undefined) missing.add(v);
        else if (to !== v) {
          settings[k] = to;
          changes.push(`${n.id}: connection ${v} → ${to}`);
        }
      } else if (o.values && Object.prototype.hasOwnProperty.call(o.values, v)) {
        settings[k] = o.values[v];
        changes.push(`${n.id}: ${k} ${v} → ${o.values[v]}`);
      }
    }
    return { ...n, settings };
  });
  return { definition: { ...input, nodes }, changes, missing: [...missing].sort() };
}

/** A file in a repository: a path and its text. */
export interface GitFile {
  path: string;
  content: string;
}

/**
 * Where definitions are kept in Git. The host implements it over its
 * own Git hosting; the runtime ships no Git client and calls no service.
 * `memoryGit()` in `@kraftwizard/workflow-core/testing` is a fake.
 */
export interface GitAdapter {
  /** The files under `dir` at the branch's head. */
  read(dir: string): Promise<GitFile[]>;
  /** Writes and deletes (`content: null`) files in one commit; returns its ID. */
  commit(files: Array<{ path: string; content: string | null }>, message: string): Promise<{ id: string }>;
}

/** JSON with keys in a fixed order and two-space indents, so a diff shows only what changed. */
export function stableJson(value: unknown): string {
  const sort = (v: unknown): unknown => (Array.isArray(v) ? v.map(sort) : isObject(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v);
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}

/** Definitions as files: `<dir>/<id>.json`, stable JSON. */
export function toGitFiles(definitions: WorkflowDefinition[], dir = 'workflows'): GitFile[] {
  return definitions.map((d) => ({ path: `${dir}/${d.id}.json`, content: stableJson(d) }));
}

/**
 * Definitions from files: each JSON file migrated and validated. Files that
 * don't parse, or whose definition has errors, come back in `problems` and
 * aren't returned as definitions.
 */
export function fromGitFiles(files: GitFile[], o: { registry?: StepRegistry } = {}): { definitions: WorkflowDefinition[]; problems: Array<{ path: string; issues: Array<Pick<ValidationIssue, 'code' | 'message' | 'nodeId'>> }> } {
  const definitions: WorkflowDefinition[] = [];
  const problems: Array<{ path: string; issues: Array<Pick<ValidationIssue, 'code' | 'message' | 'nodeId'>> }> = [];
  for (const f of files.filter((x) => x.path.endsWith('.json'))) {
    let raw: unknown;
    try {
      raw = JSON.parse(f.content);
    } catch (e) {
      problems.push({ path: f.path, issues: [{ code: 'format.shape', message: `Not JSON: ${(e as Error).message}` }] });
      continue;
    }
    const errors = validate(raw, { registry: o.registry }).issues.filter((i) => i.level === 'error');
    if (errors.length) problems.push({ path: f.path, issues: errors.map(({ code, message, nodeId }) => ({ code, message, ...(nodeId ? { nodeId } : {}) })) });
    else definitions.push(migrate(raw, o.registry).definition);
  }
  return { definitions, problems };
}

/**
 * Commits the definitions that differ from what `dir` holds, and deletes
 * files of workflows no longer in the list when `prune` is set. Commits
 * nothing when nothing changed.
 */
export async function pushToGit(git: GitAdapter, definitions: WorkflowDefinition[], o: { message: string; dir?: string; prune?: boolean }): Promise<{ commit: string | null; changed: string[] }> {
  const dir = o.dir ?? 'workflows';
  const now = new Map((await git.read(dir)).map((f) => [f.path, f.content]));
  const files = toGitFiles(definitions, dir);
  const writes: Array<{ path: string; content: string | null }> = files.filter((f) => now.get(f.path) !== f.content);
  if (o.prune) for (const path of now.keys()) if (path.endsWith('.json') && !files.some((f) => f.path === path)) writes.push({ path, content: null });
  if (!writes.length) return { commit: null, changed: [] };
  const { id } = await git.commit(writes, o.message);
  return { commit: id, changed: writes.map((w) => w.path) };
}

/** The definitions `dir` holds at the head, checked like {@link fromGitFiles}. */
export async function pullFromGit(git: GitAdapter, o: { dir?: string; registry?: StepRegistry } = {}) {
  return fromGitFiles(await git.read(o.dir ?? 'workflows'), o);
}
