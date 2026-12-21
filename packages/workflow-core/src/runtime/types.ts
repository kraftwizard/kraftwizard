/**
 * Runtime types: the run record (spec/runs.md), the event schema,
 * the four adapters and step handlers.
 */
import type { WorkflowDefinition, WorkflowNode } from '../format/types';
import type { StepManifest } from '../steps/types';
import type { DecisionForm } from '../steps/decision-form';
import type { Limits } from './limits';

/** Where a run is. {@link FINAL_STATUSES} are the ones it ends in. */
export type RunStatus = 'queued' | 'running' | 'waiting' | 'paused' | 'succeeded' | 'failed' | 'filtered' | 'cancelled' | 'timed_out';
/** The statuses a run ends in. */
export const FINAL_STATUSES: readonly RunStatus[] = ['succeeded', 'failed', 'filtered', 'cancelled', 'timed_out'];
/** A production run, or a test run from the editor. */
export type RunMode = 'production' | 'test';
/**
 * How a test run treats steps that call outside services: `dry` uses sample
 * outputs, `live` calls them.
 */
export type TestMode = 'dry' | 'live';

/** Why a run failed: a code, a message and, when a step failed, its ID. */
export interface RunError {
  nodeId?: string;
  /** The step's setting at fault, when the error names one. */
  field?: string;
  code: string;
  message: string;
}

/** One attempt at a step: when it started and ended, and its error if it failed. */
export interface Attempt {
  startedAt: string;
  endedAt?: string;
  error?: { code: string; message: string; retryable: boolean; field?: string };
}

/**
 * A step's result in a run: its status, the port it took, its output (or a
 * `$ref` to a stored one) and every attempt.
 */
export interface StepRecord {
  status: 'running' | 'succeeded' | 'failed' | 'skipped' | 'waiting';
  port?: string;
  output?: unknown;
  outputRef?: string;
  attempts: Attempt[];
  iterations?: Array<{ index: number; status: 'succeeded' | 'failed'; output?: unknown }>;
  skipReason?: 'branch' | 'disabled';
  warning?: string;
  pinned?: boolean;
  /** An operator skipped this failed step with an output they entered. */
  manual?: { by: string; at: string };
  /** The run a Run workflow step started. */
  childRunId?: string;
}

export type WaitKind = 'delay' | 'event' | 'approval' | 'callback' | 'workflow';

/** What a waiting run is waiting for: a time, an app event or an approval, with its deadline. */
export interface WaitRecord {
  /** Unique per wait; resuming compares it so a wait resumes once. */
  id: string;
  nodeId: string;
  kind: WaitKind;
  since: string;
  resumeAt?: string;
  deadline?: string;
  timeoutPort?: string;
  event?: { type: string; matchKey: string; matchValue: string };
  approver?: string;
  message?: string;
  /** The decision form the approver fills in, for the host's inbox to draw. */
  form?: DecisionForm;
  /** SHA-256 hashes of the resume tokens; never sent in events. */
  tokenHashes?: string[];
  iteration?: number;
  /** A Run workflow step's wait: the run it waits for. */
  child?: string;
  /** Everyone who can decide, when there are several. */
  approvers?: string[];
  /** How the approvers' votes decide: any one, all of them, or `required` of them. */
  rule?: { kind: 'any' | 'all' | 'count'; required?: number };
  /** The votes so far, when the rule needs several. */
  votes?: ApprovalVote[];
  /** Which approver each resume token belongs to, by token hash. */
  tokenApprovers?: Record<string, string>;
  /** Milliseconds between reminders to the approvers who haven't decided. */
  remindEveryMs?: number;
  /** When, and to whom, the request escalates. */
  escalateAt?: string;
  escalateTo?: string;
  /** The approver it escalated to, who can then decide alone. */
  escalatedTo?: string;
  /** Whether approve and reject links go out with the tokens. */
  links?: boolean;
}

/** One approver's decision on a request that needs several. */
export interface ApprovalVote {
  by: string;
  decision: 'approved' | 'rejected';
  at: string;
  comment?: string | null;
  values?: Record<string, unknown>;
}

/**
 * A run, as hosts and the run inspector see it: its status, input, output, and
 * the record of every step (spec/runs.md).
 */
export interface RunRecord {
  id: string;
  tenantId: string;
  workflowId: string;
  version: number | null;
  definitionHash: string;
  schemaVersion: number;
  mode: RunMode;
  testMode?: TestMode;
  status: RunStatus;
  input: unknown;
  trigger: { nodeId: string; type: string };
  idempotencyKey?: string;
  replayOf?: string;
  /** For a run started by another run's error path: that run's ID. */
  errorPathOf?: string;
  /** A run moved to another version while it waited: where it came from, when, and by whom. */
  migratedFrom?: Array<{ version: number | null; definitionHash: string; at: string; by: string }>;
  /** A run started again on the current version: the run it repeats, and that run's version. */
  rerunOf?: { runId: string; version: number | null; definitionHash: string };
  /** For a run started by a Run workflow step: that run, the step, and how deep the calls go. */
  parent?: { runId: string; nodeId: string; depth: number };
  /**
   * Keys the host gave the run's data subjects — a person, a submission —
   * so their runs can be found and deleted together (GDPR erasure). Runs it
   * starts (replays, the runs Run workflow steps start, error paths) carry them too.
   */
  subjects?: string[];
  /** The host's own reference for the run, as its start or `beforeStart` gave it. */
  hostRef?: string;
  /** Paused by the host's pause switch for its workflow or tenant, not by hand; `resumeHeld()` continues it. */
  held?: true;
  queuedAt: string;
  startedAt?: string;
  endedAt?: string;
  activeMs: number;
  steps: Record<string, StepRecord>;
  /** What the run is waiting for, when every branch is waiting. */
  waiting?: WaitRecord;
  /**
   * Every wait of a run whose parallel branches wait at once,
   * while other branches may still run; `waiting` is the first of them once
   * every branch waits. Storage adapters find tokens and events in these too.
   */
  waits?: WaitRecord[];
  error?: RunError;
  output?: unknown;
  /** The version of @kraftwizard/workflow-core that started the run, for support. */
  runtimeVersion?: string;
  /** Its workflow's queue priority: 1 high, -1 low. */
  priority?: number;
  /** Paths whose values were replaced with a `sha256:` hash when the run finished. */
  hashedPaths?: string[];
}

/** The runtime's private progress for a run, saved with it after every step. */
export interface RunState {
  /** The next step to run, or null when there is none. */
  next: { nodeId: string; from?: string } | null;
  /** Step outputs by step ID, as expressions read them; large ones as `{ $ref }`. */
  data: Record<string, unknown>;
  vars: Record<string, unknown>;
  loops: LoopFrame[];
  executed: number;
  /** Steps run in later loop passes, when the limits don't count them in `executed`. */
  loopExecuted?: number;
  /** Attempts of the current step so far. */
  attempt: number;
  /** Secret values this job has used, so they can be redacted. Never saved. */
  secretsUsed?: string[];
  /** Set by a retry from the failed step, so the step keeps its earlier attempts. */
  retrying?: boolean;
  /** A failed step an operator is skipping, and the output and port to continue with. */
  skip?: { nodeId: string; output: unknown; port: string; by: string };
  /** Test runs: chosen outcomes and pinned outputs. */
  test?: {
    outcomes?: Record<string, string>;
    pins?: Record<string, unknown>;
    /** Steps to pause before, where it is paused now, and the one it may now run once. */
    breakpoints?: string[];
    pausedAt?: string;
    released?: string;
  };
  /** A decision or event that resumes the current wait. */
  resume?: { by: 'time' | 'event' | 'decision' | 'deadline' | 'callback' | 'workflow'; payload?: unknown };
  /** When the run last started a step, for active time. */
  activeSince?: number;
  /** Parallel branches other than the running one. */
  branches?: Branch[];
  /** Merges branches are arriving at: who arrived, and whether it has continued. */
  joins?: Record<string, { arrived: string[]; ready?: boolean; fired?: boolean }>;
  /** What ended a parallel branch's wait, by wait ID, until the branch runs again. */
  resumes?: Record<string, NonNullable<RunState['resume']>>;
  /** Steps a worker has taken; tells a branch's wait ending apart from another worker's step. */
  tick?: number;
  /** Flow control: this run's place among debounced runs, and whether a throttle held it back. */
  flow?: { debounce?: { key: string; n: number }; throttled?: boolean };
  /** A finished run still has to continue the run that started it or start its error path; a queued job does it. */
  after?: boolean;
}

/** A parallel branch that isn't running right now, and why. */
export interface Branch {
  next: RunState['next'];
  loops: LoopFrame[];
  attempt: number;
  resume?: RunState['resume'];
  retrying?: boolean;
  /** Waiting for this wait to end. */
  waitId?: string;
  /** At this Merge, until no other branch can still reach it. */
  join?: string;
  /** Retrying after a backoff: not before this time, in ms since the epoch. */
  notBefore?: number;
}

/** A loop in progress: its items (none for a Repeat), the current index and each pass's result so far. */
export interface LoopFrame {
  loopId: string;
  items: unknown[];
  index: number;
  entry: string;
  results: Array<{ index: number; status: 'succeeded' | 'failed'; output?: unknown }>;
  failed: number;
}

/* ---------------------------------- events ---------------------------------- */

/** Every event type a run emits. */
export type RunEventType =
  | 'run.queued'
  | 'run.started'
  | 'run.waiting'
  | 'run.resumed'
  | 'run.paused'
  | 'run.cancelled'
  | 'run.succeeded'
  | 'run.failed'
  | 'run.filtered'
  | 'run.timed_out'
  | 'step.started'
  | 'step.succeeded'
  | 'step.failed'
  | 'step.skipped'
  | 'step.waiting'
  | 'loop.item'
  | 'flow.throttled'
  | 'flow.debounced'
  | 'flow.batched'
  | 'run.migrated'
  | 'branch.started'
  | 'branch.ended'
  | 'approval.requested'
  | 'approval.voted'
  | 'approval.reminded'
  | 'approval.escalated'
  | 'approval.decided'
  | 'approval.expired'
  | 'schedule.fired'
  | 'schedule.missed'
  | 'connection.needsReauth'
  /** A run reached one of its limits: `data.limit` is the code, such as `limit.steps`. */
  | 'limit.reached';

/**
 * One thing that happened to a run, in the `kw.run-event/1` schema.
 * Stored with the run and passed to `runtime.on()` listeners.
 */
export interface RunEvent {
  schema: 'kw.run-event/1';
  id: string;
  type: RunEventType;
  at: string;
  tenantId: string;
  runId: string;
  workflowId: string;
  version: number | null;
  nodeId?: string;
  data?: Record<string, unknown>;
  /** The run's `hostRef`, on every event of a run that has one. */
  hostRef?: string;
}

/* --------------------------------- adapters --------------------------------- */

/**
 * A run as storage holds it: the record, the runtime's private state and a
 * revision for optimistic concurrency.
 */
export interface StoredRun {
  run: RunRecord;
  state: RunState;
  /** Optimistic-concurrency version; every save increments it. */
  rev: number;
}

/** Which runs to list, count or delete: by workflow, status, mode, version and queued time. */
export interface RunFilter {
  workflowId?: string;
  status?: RunStatus | RunStatus[];
  mode?: RunMode;
  version?: number;
  /** The trigger's step type, e.g. `trigger.webhook`. */
  trigger?: string;
  /** ISO times, inclusive. */
  from?: string;
  to?: string;
  /** These runs only, by ID. */
  ids?: readonly string[];
  /** Runs whose `subjects` include this key. */
  subject?: string;
  /** False leaves out replays and re-runs (`replayOf`, `rerunOf`), which aren't metered. */
  replays?: boolean;
}

/** One page of a list, with the cursor for the next page when there is one. */
export interface Page<T> {
  items: T[];
  cursor?: string;
}

/** A workflow that is live for a tenant: the definition snapshot its trigger starts runs on. */
export interface Activation {
  tenantId: string;
  workflowId: string;
  definitionHash: string;
  version: number | null;
  activatedAt: string;
  /** The app event its trigger starts on, for `findEventListeners`. */
  event?: string;
}

/**
 * An active schedule trigger: its cron and time zone, the next tick due, and
 * what to do about ticks missed while no worker ran.
 */
export interface ScheduleRecord {
  tenantId: string;
  workflowId: string;
  definitionHash: string;
  cron: string;
  timezone: string;
  missed: 'once' | 'all' | 'skip';
  /** The next tick due, ISO. */
  nextAt: string;
}

/**
 * Storage: runs, their state and events, definition snapshots,
 * activations, schedules and blobs. Every call is tenant-scoped.
 */
export interface StorageAdapter {
  putDefinition(tenantId: string, hash: string, definition: WorkflowDefinition): Promise<void>;
  getDefinition(tenantId: string, hash: string): Promise<WorkflowDefinition | null>;

  /**
   * Creates a run. With an idempotency key already used by the tenant within
   * `dedupeMs`, returns that run instead and `created: false`.
   */
  createRun(run: RunRecord, state: RunState, events: RunEvent[], dedupeMs: number, jobs?: OutboxWrite): Promise<{ run: RunRecord; created: boolean }>;
  getRun(tenantId: string, runId: string): Promise<StoredRun | null>;
  /**
   * Saves if `rev` still matches, with the events, atomically. False when
   * someone else saved first. With an {@link outbox}, `jobs` are queued — and
   * the job being worked acked — in the same transaction, and not at all when
   * the save loses.
   */
  saveRun(stored: StoredRun, events: RunEvent[], jobs?: OutboxWrite): Promise<boolean>;
  /**
   * The transactional outbox: the queue this storage writes jobs into
   * in the same transaction as `createRun` and `saveRun`. When it is the
   * runtime's own queue, the runtime hands every job to the save that needs
   * it, so a crash between a save and an enqueue can't strand a run or run a
   * step twice. Without it the runtime saves, then enqueues: a crash in
   * between can leave a run with no job, which {@link stuckRuns} and
   * `runtime.sweep()` find again.
   */
  readonly outbox?: QueueAdapter;
  /**
   * Runs that may have lost their job, across tenants, for
   * `runtime.sweep()`: queued or running runs last saved before
   * `quietBefore`, and unfinished runs with a wait whose time (a delay's end
   * or a deadline) passed before it. ISO times. Optional; the sweeper needs it.
   */
  stuckRuns?(o: { quietBefore: string; limit: number }): Promise<Array<{ tenantId: string; runId: string }>>;
  /**
   * Removes what has stopped mattering, up to `limit` of each:
   * flow counters and claims past their time to live, and blobs of finished
   * runs that the run no longer refers to (replaced, or written by a save
   * that lost). Optional; `runtime.prune()` and `work()` call it.
   */
  prune?(o: { now: string; limit: number }): Promise<{ counters: number; claims: number; blobs: number }>;
  /**
   * Deletes up to `limit` finished runs queued before `before` — of one
   * tenant, or of every tenant — with their events, tokens and blobs, and
   * says which tenants lost how many. Optional;
   * `runtime.pruneRuns()` needs it for every tenant at once.
   */
  pruneRuns?(o: { before: string; tenantId?: string; limit: number }): Promise<Record<string, number>>;
  /** How many runs are queued, running, waiting and paused, across tenants. Optional; `runtime.observe()` reports it. */
  openRuns?(): Promise<Partial<Record<'queued' | 'running' | 'waiting' | 'paused', number>>>;
  listRuns(tenantId: string, filter: RunFilter, page: { cursor?: string; limit: number }): Promise<Page<RunRecord>>;
  countRuns(tenantId: string, filter: RunFilter): Promise<number>;
  listEvents(tenantId: string, runId: string): Promise<RunEvent[]>;
  /**
   * Waiting runs of a tenant whose wait is for this event type. With
   * `payload` it may return only the waits the payload can match —
   * whose `matchKey` holds `matchValue` in it — so an event doesn't read
   * every run waiting for its type; the runtime checks each match anyway.
   */
  findEventWaits(tenantId: string, eventType: string, payload?: Record<string, unknown>): Promise<Array<{ runId: string; wait: WaitRecord }>>;
  /** The run waiting with this token hash, if any. */
  findTokenWait(tokenHash: string): Promise<{ tenantId: string; runId: string } | null>;
  /**
   * True when `findEventWaits` and `findTokenWait` look in `run.waits` as
   * well as `run.waiting`, whatever the run's status — so parallel branches
   * can wait at once. Without it, a branch that starts waiting
   * while another branch runs fails with `parallel.waits`.
   */
  readonly multipleWaits?: boolean;
  deleteRuns(tenantId: string, filter: RunFilter): Promise<number>;

  putBlob(tenantId: string, runId: string, data: string): Promise<string>;
  getBlob(tenantId: string, ref: string): Promise<string | null>;
  /** Removes one blob. Optional; without it a replaced blob stays until its run is deleted. */
  deleteBlob?(tenantId: string, ref: string): Promise<void>;

  setActivation(activation: Activation | { tenantId: string; workflowId: string; definitionHash: null }): Promise<void>;
  getActivation(tenantId: string, workflowId: string): Promise<Activation | null>;
  /**
   * Active workflows of a tenant whose trigger is this app event: an App
   * event trigger set to it, or any whose activation's `event` it is.
   */
  findEventListeners(tenantId: string, eventType: string): Promise<Activation[]>;
  putSchedule(schedule: ScheduleRecord): Promise<void>;
  deleteSchedule(tenantId: string, workflowId: string): Promise<void>;
  dueSchedules(now: string, limit: number): Promise<ScheduleRecord[]>;
  /**
   * Claims up to `limit` due schedules for `leaseMs`, so other workers
   * running the scheduler at once pass over them and take the next ones.
   * `advanceSchedule` ends the claim. Optional; without it every worker
   * reads the same due schedules and the tick's run is started once anyway.
   */
  claimSchedules?(now: string, limit: number, leaseMs: number): Promise<ScheduleRecord[]>;
  /** Moves a schedule's next tick forward, if it still is `fromNextAt`. False when another worker did. */
  advanceSchedule(tenantId: string, workflowId: string, fromNextAt: string, toNextAt: string): Promise<boolean>;

  /** True the first time `key` is claimed within `ttlMs`. */
  claimOnce(key: string, ttlMs: number): Promise<boolean>;
  /**
   * Ends a claim before its time to live, so the next `claimOnce` of `key`
   * succeeds: a token refresh releases its claim when it's done.
   * Optional; without it a claim lasts its time to live.
   */
  releaseClaim?(key: string): Promise<void>;

  /**
   * Adds `by` (0 reads) to the counter `key` and returns its new value; a
   * counter left alone for `ttlMs` starts again from 0. Keys start with the
   * tenant ID and U+0001, so deleting a tenant can remove them. Optional;
   * throttles and debounce need it.
   */
  bump?(key: string, by: number, ttlMs: number): Promise<number>;

  /**
   * Everything stored for a tenant, as JSON. Optional for custom
   * adapters; `runtime.exportTenant` needs it.
   */
  exportTenant?(tenantId: string): Promise<TenantData>;
  /**
   * Removes every row and stored payload of a tenant: runs, events, wait
   * tokens, blobs, definitions, activations and schedules.
   * Optional for custom adapters; `runtime.deleteTenant` needs it.
   */
  deleteTenant?(tenantId: string): Promise<void>;
}

/** What a storage adapter holds for one tenant. */
export interface TenantData {
  definitions: Array<{ hash: string; definition: WorkflowDefinition }>;
  activations: Activation[];
  schedules: ScheduleRecord[];
  runs: Array<{ run: RunRecord; state: RunState; events: RunEvent[]; blobs: Record<string, string> }>;
}

/** A tenant's data as `runtime.exportTenant` returns it: JSON, for GDPR export. */
export interface TenantExport extends TenantData {
  schema: 'kw.tenant-export/1';
  tenantId: string;
  exportedAt: string;
}

/* ---------------------------------- audit ---------------------------------- */

/** Who did something, as the host knows them. */
export interface Actor {
  /** `user` for a person, `api` for the host's own code or an API key, `system` for the runtime itself. */
  type: 'user' | 'api' | 'system';
  id: string;
  name?: string;
}

/** Every action an {@link AuditEvent} records. */
export type AuditAction =
  | 'run.cancelled'
  | 'run.paused'
  | 'run.resumed'
  | 'run.retried'
  | 'run.replayed'
  | 'run.step_skipped'
  | 'run.migrated'
  | 'run.rerun'
  | 'approval.decided'
  | 'workflow.activated'
  | 'workflow.deactivated'
  | 'runs.deleted'
  | 'tenant.exported'
  | 'tenant.deleted'
  /** A step read a secret or a connection, by name; never its value. */
  | 'credential.used';

/**
 * One thing a person or the host did to runs, workflows or a tenant's data
 *. A host builds its audit log from these; the runtime keeps none.
 */
export interface AuditEvent {
  schema: 'kw.audit/1';
  id: string;
  at: string;
  tenantId: string;
  actor: Actor;
  action: AuditAction;
  target: { type: 'run' | 'workflow' | 'tenant'; id: string; workflowId?: string };
  data?: Record<string, unknown>;
}

/**
 * What a queued job does: `advance` runs the next step, `wake` ends a timed
 * wait, `deadline` ends a wait whose deadline passed, and `remind` and
 * `escalate` nudge an approval that is still open.
 */
export type JobKind = 'advance' | 'wake' | 'deadline' | 'remind' | 'escalate';

/** A job to queue with a save: what `enqueue` takes, and when it is due (ms since the epoch; now when absent). */
export interface OutboxJob {
  job: Omit<Job, 'id'> & { id?: string };
  runAt?: number;
}

/**
 * A run being created, as a storage adapter's `onCreateRun` sees it: the
 * record, `hostRef` included, and its first events (`run.queued` first).
 */
export interface CreatedRun {
  run: RunRecord;
  events: readonly RunEvent[];
}

/**
 * A host's own write in the step that creates a run, such as counting it
 * against a plan: called once for each run created, not for a repeated
 * delivery that finds an earlier one. It commits or fails with the run: when
 * it throws, no run is created and `createRun` rejects with its error. `tx` is
 * the adapter's transaction, where it has one.
 */
export type CreateRunHook<Tx = undefined> = (created: CreatedRun, tx: Tx) => void | Promise<void>;

/** What a save with an outbox writes to the queue in its own transaction. */
export interface OutboxWrite {
  enqueue: OutboxJob[];
  /** The job whose work this save records; acked with it, so it can't be delivered again. */
  ack?: LeasedJob;
}

/** A queued job. It carries only IDs; the run's state is in storage. */
export interface Job {
  id: string;
  kind: JobKind;
  tenantId: string;
  runId: string;
  /** For wake and deadline jobs: the wait they are for. */
  waitId?: string;
  /** Per-workflow concurrency. */
  workflowKey?: string;
  workflowCap?: number;
  /**
   * Its workflow's priority: 1 high, -1 low. A queue that supports it
   * moves the job up to {@link PRIORITY_PLACES} places ahead or behind in the
   * tenant-fair line; one that doesn't runs it in turn.
   */
  priority?: number;
}

/** How many places in the fair line a high- or low-priority job moves. */
export const PRIORITY_PLACES = 64;

/** A job a worker has leased from the queue, with the lease to ack, release or extend it. */
export interface LeasedJob extends Job {
  lease: string;
  /** How many times this job has been leased. */
  deliveries: number;
}

/** How many jobs to lease, for how long, and the per-tenant cap. */
export interface DequeueOptions {
  limit: number;
  leaseMs: number;
  /** Most jobs one tenant may have leased at once. */
  tenantCap?: (tenantId: string) => number;
  /** Dedicated workers: lease only these tenants' jobs, or none of those tenants' jobs. */
  tenants?: { only?: readonly string[]; except?: readonly string[] };
}

/**
 * Queue and scheduler. Jobs carry no payload beyond IDs;
 * the run's state is in storage. Order is fair across tenants.
 */
export interface QueueAdapter {
  /** Adds a job, due at `runAt` (ms since epoch) or now. */
  enqueue(job: Omit<Job, 'id'> & { id?: string }, runAt?: number): Promise<void>;
  /** Leases up to `limit` due jobs, oldest fair position first. */
  dequeue(options: DequeueOptions): Promise<LeasedJob[]>;
  /**
   * True when `dequeue` honours `tenants`. A runtime with
   * dedicated pools refuses to run workers on a queue without it, so a
   * pinned tenant is never served by the shared pool.
   */
  readonly tenantFilter?: boolean;
  ack(job: LeasedJob): Promise<void>;
  /** Gives a job back, due again at `runAt`. */
  release(job: LeasedJob, runAt?: number): Promise<void>;
  /** Extends a lease; false if it was lost. */
  extend(job: LeasedJob, leaseMs: number): Promise<boolean>;
  stats(): Promise<{ due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number }>;
  /**
   * The jobs a run has queued, due, delayed or leased. Optional;
   * `runtime.sweep()` needs it to tell a lost job from a delayed one.
   */
  jobsFor?(tenantId: string, runId: string): Promise<Array<Pick<Job, 'kind' | 'waitId'>>>;
  /**
   * The tenants whose oldest due job has waited longest, with how long and
   * how many are due, at most `limit`. Optional; `runtime.observe()`
   * reports it.
   */
  tenantLag?(limit: number): Promise<Array<{ tenantId: string; due: number; oldestDueMs: number }>>;
  /** Removes every job of a tenant, leased or not, and its fair-queuing state. Optional for custom adapters. */
  deleteTenant?(tenantId: string): Promise<number>;
}

/** A connection's credentials: a bearer token, an API key, basic auth or an OAuth 2 access token. */
export type ConnectionAuth =
  | { kind: 'bearer'; token: string }
  | { kind: 'apiKey'; in: 'header' | 'query'; name: string; value: string }
  | { kind: 'basic'; username: string; password: string }
  | { kind: 'oauth2'; accessToken: string; expiresAt?: string };

/**
 * An app connection the host resolves for a step: its type,
 * credentials and any other data the step needs.
 */
export interface Connection {
  id: string;
  /** `slack`, `http`, `ai`, `partner`, `mcp`, or a host type. */
  type: string;
  auth: ConnectionAuth;
  /** Anything else the step needs: an API base URL, a model, a partner account ID. */
  data?: Record<string, unknown>;
  status?: 'ok' | 'needs_reauth';
}

/** Credentials: the host resolves secrets and connections when a step runs. */
export interface CredentialsAdapter {
  secret(tenantId: string, name: string): Promise<string | undefined>;
  connection(tenantId: string, connectionId: string): Promise<Connection | undefined>;
  /** Refreshes an expired token and saves the rotated one. The runtime calls it once per connection at a time. */
  refresh?(tenantId: string, connectionId: string): Promise<Connection>;
  /** A connection failed with 401 and needs the person to reconnect. */
  needsReauth?(tenantId: string, connectionId: string, reason: string): Promise<void>;
}

/* --------------------------------- handlers --------------------------------- */

/** What a wait step asks the runtime to wait for: a time, an app event or an approval. */
export type WaitRequest =
  | { kind: 'delay'; until: Date }
  | { kind: 'event'; event: { type: string; matchKey: string; matchValue: string }; deadline: Date; timeoutPort: string }
  | {
      kind: 'approval';
      approver: string;
      message: string;
      deadline: Date;
      timeoutPort: string;
      links: boolean;
      form?: DecisionForm;
      /** Everyone who can decide, and how their votes decide. */
      approvers?: string[];
      rule?: { kind: 'any' | 'all' | 'count'; required?: number };
      /** Remind the approvers who haven't decided this often, and escalate at a time to someone. */
      remindEveryMs?: number;
      escalate?: { at: Date; to: string };
    }
  /** A custom step waiting for an outside system to call back; made by `ctx.suspend()`. */
  | { kind: 'callback'; tokenHash: string; deadline: Date }
  /** A Run workflow step waiting for the run it started. */
  | { kind: 'workflow'; runId: string; deadline: Date };

/** What a handler returns: an output and port, a wait, an end, a filtered run, or items to loop over. */
export type StepResult =
  | { output?: unknown; port?: string; warning?: string; vars?: Record<string, unknown> }
  | { wait: WaitRequest }
  | { end: { status: 'succeeded' | 'failed'; message?: string } }
  | { filtered: true; output?: unknown }
  | { loop: { items: unknown[] } };

/** The host's logger. A step's log calls reach it with the run's secrets redacted. */
export interface Logger {
  debug(message: string, fields?: Record<string, unknown>): void;
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
}

/** What a handler receives. */
export interface StepContext {
  tenantId: string;
  runId: string;
  workflowId: string;
  node: WorkflowNode;
  manifest: StepManifest;
  /** Settings with templates rendered, coerced to each field's type. */
  settings: Record<string, unknown>;
  /** Settings as written. */
  raw: Record<string, unknown>;
  attempt: number;
  /** The same for every attempt of this step: `<runId>:<stepId>[:<index>]`. */
  idempotencyKey: string;
  /** This tenant's limits, e.g. `httpResponseBytes` for a step that downloads. */
  limits: Readonly<Limits>;
  /** Aborted when the step times out or the run is cancelled. */
  signal: AbortSignal;
  mode: RunMode;
  dry: boolean;
  /** For a wait step called again: why it resumed. */
  resumed?: { by: 'time' | 'event' | 'decision' | 'deadline' | 'callback' | 'workflow'; payload?: unknown };
  /** In a test run: the outcome the tester chose for this step. */
  outcome?: string;
  /**
   * Waits for an outside system to call back. Give `token` to the
   * outside system and return `wait`; the run holds no worker until
   * `runtime.resumeWait(token, payload)` — then the handler runs again with
   * `resumed: { by: 'callback', payload }` — or the timeout passes, with
   * `resumed: { by: 'deadline' }`, when the handler returns what a timeout
   * means for its step (an output and port, or an error). Reuses suspend and
   * resume.
   */
  suspend(o: { timeoutSeconds: number }): { token: string; wait: { wait: WaitRequest } };
  /**
   * A template rendered to text. `encode` encodes each inserted value for
   * where it lands — HTML, a URL, JSON — so a value can't change its
   * surroundings.
   */
  render(template: string, encode?: (value: unknown) => string): string;
  value(template: string): unknown;
  /** A secret of this run's tenant only. Redacted wherever it appears later. */
  secret(name: string): Promise<string | undefined>;
  /** An app connection of this run's tenant only. */
  connection(connectionId: string): Promise<Connection>;
  /** Marks a connection as needing re-authorisation. */
  needsReauth(connectionId: string, reason: string): Promise<void>;
  log: Logger;
  env: Record<string, unknown>;
  /** The workflow's time zone. */
  timezone: string;
  /**
   * Now plus `amount` of `unit`: `minutes`, `hours`, `days`, or
   * `workingHours` and `workingDays` in the workflow's business calendar.
   */
  addTime(amount: number, unit: string): Date;
  /** The step the run arrived from. */
  from?: string;
  /** For a Merge that waited for every branch: the steps the branches arrived from. */
  joined?: string[];
  now(): Date;
  /** For a loop step: its body's results so far, when the run continues from Done. */
  loopResult?: { count: number; results: LoopFrame['results']; failed: number };
}

/**
 * Runs one step type on the server. Registered with the runtime by
 * step type; the editor never imports one.
 */
export type StepHandler = (ctx: StepContext) => StepResult | Promise<StepResult>;

/** A sample output for dry runs; defaults to one built from the manifest's output schema. */
export type SampleHandler = (ctx: StepContext) => unknown;
