/**
 * The example's backend: drafts, versions and runs for each account, on the
 * workflow runtime. Plain functions, no HTTP — `routes.ts` puts them behind
 * route handlers, and the tests call them directly.
 *
 * Everything here is in memory and is lost on restart. In production, use
 * the Postgres adapters from `@kraftwizard/workflow-core/postgres`
 * (`postgresStorage(pool)`, `postgresQueue(pool)`), keep drafts and versions
 * in your own tables, and run workers in their own process.
 */
import {
  createRuntime,
  createWebhookHandler,
  FatalError,
  migrate,
  MemoryQueue,
  MemoryStorage,
  type Clock,
  type RunEvent,
  type RunFilter,
  type RunRecord,
  type WorkflowDefinition,
} from '@kraftwizard/workflow-core';
import type { RunListLoadRequest, RunListPage, SaveConflict, TestRunRequest, VersionInfo } from '@kraftwizard/workflow-builder';
import { accountById } from './account';
import { createConnectionStore } from './connections';
import { registry } from './steps';
import { leadRouting, WORKFLOW_ID } from './workflow';

/** Per-account secrets. The webhook trigger reads `webhook:<workflowId>`. */
export const DEV_WEBHOOK_SECRET = 'whsec_ZXhhbXBsZS1zZWNyZXQtZm9yLWxvY2FsLWRldmVsb3BtZW50';
const SECRETS: Record<string, Record<string, string>> = {
  acme: { [`webhook:${WORKFLOW_ID}`]: process.env.KW_WEBHOOK_SECRET ?? DEV_WEBHOOK_SECRET },
  globex: { [`webhook:${WORKFLOW_ID}`]: process.env.KW_WEBHOOK_SECRET ?? DEV_WEBHOOK_SECRET },
};

export interface Notification {
  id: string;
  tenantId: string;
  team: string;
  message: string;
  runId: string;
}

/** A message `app.postToChat` posted, and the workspace whose credentials it used. */
export interface ChatMessage {
  id: string;
  tenantId: string;
  workspace: string;
  channel: string;
  message: string;
  runId: string;
}

interface StoredWorkflow {
  draft: WorkflowDefinition;
  revision: number;
  savedBy?: string;
  savedAt?: string;
  versions: VersionInfo[];
  activeVersion: number | null;
}

/** Thrown by `saveDraft` when someone else saved since this person loaded the draft. */
export class ConflictError extends Error {
  constructor(readonly conflict: SaveConflict) {
    super('Someone else saved this workflow first');
  }
}

/** Thrown for a workflow, version or run that doesn't exist in this account. */
export class NotFoundError extends Error {}

export type RunAction = 'retry' | 'cancel' | 'pause' | 'resume' | 'approve' | 'reject';

const RANGES: Record<RunListLoadRequest['range'], number | null> = { day: 86_400_000, week: 7 * 86_400_000, month: 30 * 86_400_000, ever: null };

export function createExample(options: { clock?: Clock } = {}) {
  const storage = new MemoryStorage(options.clock);
  const queue = new MemoryQueue(options.clock);
  // Each account's connections, secrets included; the runtime asks for one when a step runs, for that run's account only.
  const connections = createConnectionStore();
  const credentials = connections.credentials((tenantId, name) => SECRETS[tenantId]?.[name]);
  /** What `app.notifyTeam` posted: this app's own inboxes. */
  const notifications: Notification[] = [];
  /** What `app.postToChat` posted, standing in for the chat provider's API. */
  const chat: ChatMessage[] = [];

  const runtime = createRuntime({
    storage,
    queue,
    credentials,
    registry,
    clock: options.clock,
    handlers: {
      'app.notifyTeam': async (ctx) => {
        const n: Notification = { id: `ntf_${notifications.length + 1}`, tenantId: ctx.tenantId, team: String(ctx.settings.team), message: String(ctx.settings.message), runId: ctx.runId };
        // ctx.idempotencyKey is the same for every attempt of this step: pass it on to outside services.
        if (!notifications.some((x) => x.runId === ctx.runId && x.team === n.team)) notifications.push(n);
        return { output: { notificationId: n.id, team: n.team } };
      },
      'app.postToChat': async (ctx) => {
        // This run's account's connection, or connection.missing: an ID from another account resolves to nothing.
        const conn = await ctx.connection(String(ctx.settings.connection));
        if (conn.status === 'needs_reauth') {
          await ctx.needsReauth(conn.id, 'The workspace revoked access');
          throw new FatalError('The chat workspace needs reconnecting', { code: 'chat.auth' });
        }
        // Here the provider's API would be called with conn.auth and ctx.idempotencyKey.
        const workspace = String(conn.data?.workspace ?? conn.id);
        if (!chat.some((m) => m.id === ctx.idempotencyKey)) {
          chat.push({ id: ctx.idempotencyKey, tenantId: ctx.tenantId, workspace, channel: String(ctx.settings.channel), message: String(ctx.settings.message), runId: ctx.runId });
        }
        return { output: { messageId: ctx.idempotencyKey, workspace } };
      },
    },
    // The plan's allowlist, enforced again when a run starts: the editor's `allowedSteps` is only the UI.
    allowedSteps: (tenantId) => accountById(tenantId)?.allowedSteps ?? null,
    tenantConcurrency: 5,
  });
  const webhook = createWebhookHandler({ runtime, storage, credentials, clock: options.clock });

  const workflows = new Map<string, StoredWorkflow>();
  const key = (tenantId: string, id: string) => `${tenantId}/${id}`;
  const now = () => new Date(options.clock?.now() ?? Date.now()).toISOString();

  function find(tenantId: string, id: string): StoredWorkflow {
    let wf = workflows.get(key(tenantId, id));
    // Every account starts with one workflow.
    if (!wf && id === WORKFLOW_ID) {
      wf = { draft: leadRouting(), revision: 1, versions: [], activeVersion: null };
      workflows.set(key(tenantId, id), wf);
    }
    if (!wf) throw new NotFoundError(`No workflow ${id}`);
    return wf;
  }

  function own(id: string, input: unknown): WorkflowDefinition {
    const { definition } = migrate(input, registry);
    if (definition.id !== id) throw new Error(`This is workflow ${definition.id}, not ${id}`);
    return definition;
  }

  return {
    runtime,
    storage,
    notifications,
    chat,
    connections,

    async getWorkflow(tenantId: string, id: string) {
      const wf = find(tenantId, id);
      return { definition: wf.draft, revision: wf.revision, activeVersion: wf.activeVersion };
    },

    async saveDraft(tenantId: string, id: string, input: unknown, o: { baseRevision: string | number | null; force: boolean; by: string }) {
      const wf = find(tenantId, id);
      const definition = own(id, input);
      if (!o.force && o.baseRevision != null && Number(o.baseRevision) !== wf.revision) {
        throw new ConflictError({ conflict: true, theirs: wf.draft, revision: wf.revision, by: wf.savedBy, at: wf.savedAt });
      }
      Object.assign(wf, { draft: definition, revision: wf.revision + 1, savedBy: o.by, savedAt: now() });
      return { revision: wf.revision };
    },

    /** Publishes the definition as the next version and makes it the active one. */
    async publish(tenantId: string, id: string, input: unknown, o: { note: string; by: string }) {
      const wf = find(tenantId, id);
      const version = (wf.versions[0]?.version ?? 0) + 1;
      const definition = { ...own(id, input), version };
      // Validates (allowlist included) and turns the webhook route on; throws InvalidDefinitionError.
      await runtime.activate(definition, { tenantId, by: o.by });
      wf.versions.unshift({ version, by: o.by, at: now(), note: o.note, definition });
      Object.assign(wf, { draft: definition, revision: wf.revision + 1, activeVersion: version, savedBy: o.by, savedAt: now() });
      return { version, revision: wf.revision };
    },

    async versions(tenantId: string, id: string): Promise<VersionInfo[]> {
      const wf = find(tenantId, id);
      return wf.versions.map((v) => ({ ...v, active: v.version === wf.activeVersion }));
    },

    async activate(tenantId: string, id: string, version: number, by: string) {
      const wf = find(tenantId, id);
      const v = wf.versions.find((x) => x.version === version);
      if (!v) throw new NotFoundError(`No version ${version}`);
      await runtime.activate(v.definition, { tenantId, by });
      wf.activeVersion = version;
    },

    async deactivate(tenantId: string, id: string, by: string) {
      const wf = find(tenantId, id);
      await runtime.deactivate(tenantId, id, by);
      wf.activeVersion = null;
    },

    /**
     * A live test run of the editor's current definition: outside steps run
     * for real, in test mode. Events go to `onEvent` as they happen.
     */
    async testRun(tenantId: string, request: Pick<TestRunRequest, 'definition' | 'input' | 'outcomes' | 'pins'>, onEvent: (event: RunEvent) => void) {
      const definition = migrate(request.definition, registry).definition;
      return runtime.test(definition, request.input, {
        tenantId,
        testMode: 'live',
        outcomes: request.outcomes,
        pins: request.pins,
        // test() passes on only this test run's own events.
        onEvent,
      });
    },

    async listRuns(tenantId: string, q: Partial<RunListLoadRequest> & { workflowId?: string }): Promise<RunListPage> {
      const filter: RunFilter = {
        ...(q.workflowId ? { workflowId: q.workflowId } : {}),
        ...(q.status && q.status !== 'all' ? { status: q.status } : {}),
        ...(q.mode && q.mode !== 'all' ? { mode: q.mode } : {}),
        ...(typeof q.version === 'number' ? { version: q.version } : {}),
      };
      const range = RANGES[q.range ?? 'ever'];
      if (range) filter.from = new Date((options.clock?.now() ?? Date.now()) - range).toISOString();
      const page = await runtime.list(tenantId, filter, { cursor: q.cursor ?? undefined, limit: 25 });
      // The runtime has no trigger filter; a workflow has one trigger, so this rarely removes anything.
      const runs = q.trigger && q.trigger !== 'all' ? page.items.filter((r) => r.trigger.type === q.trigger) : page.items;
      return { runs, next: page.cursor ?? null };
    },

    /** A run, the definition of the version it ran, and its events for the timeline. */
    async getRun(tenantId: string, runId: string): Promise<{ run: RunRecord; definition: WorkflowDefinition | null; events: RunEvent[] }> {
      const run = await runtime.get(tenantId, runId);
      if (!run) throw new NotFoundError(`No run ${runId}`);
      return { run, definition: await storage.getDefinition(tenantId, run.definitionHash), events: await runtime.events(tenantId, runId) };
    },

    async act(tenantId: string, runId: string, action: RunAction, by: string): Promise<RunRecord> {
      if (!(await runtime.get(tenantId, runId))) throw new NotFoundError(`No run ${runId}`);
      switch (action) {
        case 'retry':
          return runtime.retry(tenantId, runId, by);
        case 'cancel':
          return runtime.cancel(tenantId, runId, by);
        case 'pause':
          return runtime.pause(tenantId, runId, by);
        case 'resume':
          return runtime.resume(tenantId, runId, by);
        case 'approve':
        case 'reject':
          // By run ID: the app's own UI needs no link token. Its users decide on the
          // approver's behalf (the route has checked they may), so the audit records an override.
          return runtime.decide(tenantId, runId, action === 'approve' ? 'approved' : 'rejected', { by: { type: 'user', id: by }, override: true });
      }
    },

    /** An incoming webhook, checked against the active version's trigger and the account's secret. */
    webhook,
  };
}

export type Example = ReturnType<typeof createExample>;
