/**
 * A stand-in for your server, running in the browser so the example needs
 * none: drafts, versions and runs per account on the workflow runtime with
 * its memory adapters. Every function is async and takes the account, as an
 * API call would; swap each for a `fetch` to your backend and the screens
 * don't change. The Next.js example has the server-side version.
 *
 * Nothing here is safe as a real backend: the browser can't keep secrets
 * or enforce permissions. Reloading the page starts over.
 */
import {
  createRuntime,
  migrate,
  MemoryQueue,
  MemoryStorage,
  FINAL_STATUSES,
  type RunEvent,
  type RunFilter,
  type RunRecord,
  type WorkflowDefinition,
} from '@kraftwizard/workflow-core';
import type { RunListLoadRequest, RunListPage, SaveConflict, TestRunRequest, VersionInfo } from '@kraftwizard/workflow-builder';
import { ACCOUNTS } from './accounts';
import { registry } from './steps';
import { leadRouting, WORKFLOW_ID } from './workflow';

export interface Notification {
  id: string;
  tenantId: string;
  team: string;
  message: string;
  at: string;
}

interface StoredWorkflow {
  draft: WorkflowDefinition;
  revision: number;
  savedBy?: string;
  savedAt?: string;
  versions: VersionInfo[];
  activeVersion: number | null;
}

const RANGES: Record<RunListLoadRequest['range'], number | null> = { day: 86_400_000, week: 7 * 86_400_000, month: 30 * 86_400_000, ever: null };

const storage = new MemoryStorage();
const queue = new MemoryQueue();

/** What `app.notifyTeam` posted: this app's own inboxes. */
export const notifications: Notification[] = [];
const notificationListeners = new Set<() => void>();
const approvalTokens = new Map<string, string>();

export const runtime = createRuntime({
  storage,
  queue,
  registry,
  credentials: {
    async secret() {
      return undefined;
    },
    async connection(tenantId, id) {
      const known = ACCOUNTS.find((a) => a.tenantId === tenantId)?.connections.slack?.some((c) => c.id === id);
      return known ? { id, type: 'slack', auth: { kind: 'bearer', token: 'xoxb-not-a-real-token' } } : undefined;
    },
  },
  handlers: {
    'app.notifyTeam': async (ctx) => {
      const n: Notification = { id: `ntf_${notifications.length + 1}`, tenantId: ctx.tenantId, team: String(ctx.settings.team), message: String(ctx.settings.message), at: new Date().toISOString() };
      notifications.unshift(n);
      notificationListeners.forEach((fn) => fn());
      return { output: { notificationId: n.id, team: n.team } };
    },
    // Pretends to post: a real server would use builtInHandlers() from @kraftwizard/workflow-core/steps.
    'slack.message': async (ctx) => {
      await ctx.connection(String(ctx.settings.connection));
      return { output: { ok: true, channel: String(ctx.settings.channel), ts: String(Date.now() / 1000) } };
    },
  },
  allowedSteps: (tenantId) => ACCOUNTS.find((a) => a.tenantId === tenantId)?.allowedSteps ?? null,
  // A real server emails each approver their link; the demo keeps the token to approve from its page.
  deliverApproval: (d) => void approvalTokens.set(d.runId, d.to[0].token),
});
// One worker loop, as a server would run: webhook and form runs, retries, delays, resumed approvals.
runtime.work({ concurrency: 4, pollMs: 200 });

const workflows = new Map<string, StoredWorkflow>();

function find(tenantId: string, id: string): StoredWorkflow {
  const key = `${tenantId}/${id}`;
  let wf = workflows.get(key);
  if (!wf && id === WORKFLOW_ID) workflows.set(key, (wf = { draft: leadRouting(), revision: 1, versions: [], activeVersion: null }));
  if (!wf) throw new Error(`No workflow ${id}`);
  return wf;
}

const user = (tenantId: string) => ACCOUNTS.find((a) => a.tenantId === tenantId)?.user ?? 'someone';

export async function getWorkflow(tenantId: string, id: string) {
  const wf = find(tenantId, id);
  return { definition: wf.draft, revision: wf.revision };
}

/** Rejects with a {@link SaveConflict} when someone saved since `baseRevision`. */
export async function saveDraft(tenantId: string, definition: WorkflowDefinition, o: { baseRevision: string | number | null; force: boolean }) {
  const wf = find(tenantId, definition.id);
  if (!o.force && o.baseRevision != null && Number(o.baseRevision) !== wf.revision) {
    throw { conflict: true, theirs: wf.draft, revision: wf.revision, by: wf.savedBy, at: wf.savedAt } satisfies SaveConflict;
  }
  Object.assign(wf, { draft: definition, revision: wf.revision + 1, savedBy: user(tenantId), savedAt: new Date().toISOString() });
  return { revision: wf.revision };
}

/** Publishes the next version and makes it active. */
export async function publish(tenantId: string, input: WorkflowDefinition, note: string) {
  const wf = find(tenantId, input.id);
  const version = (wf.versions[0]?.version ?? 0) + 1;
  const definition = { ...migrate(input, registry).definition, version };
  await runtime.activate(definition, { tenantId, by: user(tenantId) });
  wf.versions.unshift({ version, by: user(tenantId), at: new Date().toISOString(), note, definition });
  Object.assign(wf, { draft: definition, revision: wf.revision + 1, activeVersion: version });
  return { version, revision: wf.revision };
}

export async function versions(tenantId: string, id: string): Promise<VersionInfo[]> {
  const wf = find(tenantId, id);
  return wf.versions.map((v) => ({ ...v, active: v.version === wf.activeVersion }));
}

export async function activate(tenantId: string, v: VersionInfo) {
  await runtime.activate(v.definition, { tenantId, by: user(tenantId) });
  find(tenantId, v.definition.id).activeVersion = v.version;
}

export async function deactivate(tenantId: string, id: string) {
  await runtime.deactivate(tenantId, id, user(tenantId));
  find(tenantId, id).activeVersion = null;
}

/** A live test run: outside steps run for real, in test mode. */
export async function testRun(tenantId: string, request: TestRunRequest, onEvent: (event: RunEvent) => void): Promise<RunRecord> {
  return runtime.test(request.definition, request.input, {
    tenantId,
    testMode: 'live',
    outcomes: request.outcomes,
    pins: request.pins,
    onEvent: (e) => {
      if (e.tenantId === tenantId && e.workflowId === request.definition.id) onEvent(e);
    },
  });
}

/** Someone submitted a form in your app: start the active version of every workflow listening for it. */
export async function submitForm(tenantId: string, form: string, answers: Record<string, unknown>): Promise<RunRecord[]> {
  const started: RunRecord[] = [];
  for (const [key, wf] of workflows) {
    if (!key.startsWith(`${tenantId}/`) || wf.activeVersion == null) continue;
    const def = wf.versions.find((v) => v.version === wf.activeVersion)!.definition;
    const trigger = def.nodes.find((n) => n.type === 'trigger.form');
    if (trigger?.settings.form === form) started.push(await runtime.start(def, answers, { tenantId }));
  }
  return started;
}

export async function listRuns(tenantId: string, workflowId: string, q: RunListLoadRequest): Promise<RunListPage> {
  const filter: RunFilter = {
    workflowId,
    ...(q.status !== 'all' ? { status: q.status } : {}),
    ...(q.mode !== 'all' ? { mode: q.mode } : {}),
    ...(q.version !== 'all' ? { version: q.version } : {}),
  };
  const range = RANGES[q.range];
  if (range) filter.from = new Date(Date.now() - range).toISOString();
  const page = await runtime.list(tenantId, filter, { cursor: q.cursor ?? undefined, limit: 25 });
  return { runs: q.trigger === 'all' ? page.items : page.items.filter((r) => r.trigger.type === q.trigger), next: page.cursor ?? null };
}

export async function getRun(tenantId: string, runId: string) {
  const run = await runtime.get(tenantId, runId);
  if (!run) throw new Error(`No run ${runId}`);
  return { run, definition: await storage.getDefinition(tenantId, run.definitionHash), events: await runtime.events(tenantId, runId) };
}

export async function decide(tenantId: string, run: RunRecord, decision: 'approved' | 'rejected') {
  const token = approvalTokens.get(run.id);
  if (!token) throw new Error('This run isn’t waiting for an approval');
  approvalTokens.delete(run.id);
  return runtime.resumeWait(token, { decision, by: user(tenantId) });
}

/** Calls `onRecord` with every changed run of the account; returns the unsubscribe function. */
export function watchRuns(tenantId: string, onRecord: (record: RunRecord) => void, runId?: string): () => void {
  return runtime.on('*', (e) => {
    if (e.tenantId !== tenantId || (runId && e.runId !== runId) || !(e.type.startsWith('run.') || e.type.startsWith('step.'))) return;
    void runtime.get(tenantId, e.runId).then((r) => r && onRecord(r));
  });
}

export const isFinal = (run: RunRecord) => FINAL_STATUSES.includes(run.status);

export function watchNotifications(fn: () => void): () => void {
  notificationListeners.add(fn);
  return () => notificationListeners.delete(fn);
}
