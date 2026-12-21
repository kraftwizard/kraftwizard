/**
 * The runtime: a step function over four adapters. Each queue job
 * loads a run's saved state, runs at most one step, and saves the result —
 * with an optimistic-concurrency check, so two workers can't both save a
 * step, and a resume, an event and a deadline can't all continue one wait.
 */
import { migrate } from '../format/migrate';
import { validate } from '../format/validate';
import { canonicalJson, definitionHash, sha256 } from '../format/hash';
import { indexGraph, descendants, isLoopType, loopBody, portOf, type GraphIndex } from '../format/graph';
import { evaluateConditions, type Condition } from '../steps/conditions';
import { nextRuns } from '../format/cron';
import { addTime, isWorkingUnit } from '../format/calendar';
import { createStepRegistry, type StepRegistry } from '../steps/registry';
import { portsOf, type StepManifest } from '../steps/types';
import type { BusinessCalendar, WorkflowDefinition, WorkflowNode } from '../format/types';
import type { FlowControl } from '../format/flow';
import { checkTestCase, type TestCase, type TestCaseResult } from '../format/test-cases';
import { stepFields, valueChanges } from '../format/diff';
import { templatePaths, templateValue, renderTemplate } from '@kraftwizard/expressions';
import { CORE_HANDLERS, mapLines, testResume } from './handlers';
import { buildScope, envSecrets, redact, renderDeadline, renderSettings, secretNames, withBudget } from './scope';
import { sampleFromSchema } from './sample';
import { DEFAULT_LIMITS, jsonBytes, type Limits } from './limits';
import { classify, DecisionValuesError, FatalError, InputError, InvalidDefinitionError, LimitError, OutputSchemaError, QuotaError, RateLimitError, RunStateError, TokenError } from './errors';
import { createWebhookHandler, type WebhookHandlerOptions, type WebhookRequest, type WebhookResponse } from './webhooks';
import { schemaIssues } from '../steps/schema-check';
import { RUNTIME_VERSION } from '../version';
import { runExport, type RunExport } from './run-export';
import { retryAfter, verdictAllows, type InboundLimit, type InboundRequest } from './inbound';
import { checkDecisionValues, type DecisionForm, type DecisionIssue } from '../steps/decision-form';
import { systemClock, type Clock } from './memory';
import { hashAt, splitPath } from './sensitive';
import { addVote, approversOf, decidesAlone, pendingApprovers } from './approvals';
import { activate as runBranch, clearRunning, isReady, park, pendingWaits, readyAt, rebase, release } from './branches';
import {
  FINAL_STATUSES,
  type Activation,
  type Actor,
  type AuditAction,
  type AuditEvent,
  type TenantExport,
  type Connection,
  type CredentialsAdapter,
  type LeasedJob,
  type OutboxJob,
  type DequeueOptions,
  type Logger,
  type QueueAdapter,
  type RunEvent,
  type RunEventType,
  type RunFilter,
  type RunMode,
  type RunRecord,
  type RunState,
  type RunStatus,
  type SampleHandler,
  type StepContext,
  type StepHandler,
  type StepRecord,
  type StepResult,
  type StorageAdapter,
  type StoredRun,
  type ScheduleRecord,
  type TestMode,
  type WaitRecord,
  type WaitRequest,
} from './types';

/**
 * A span from a {@link Tracer}: `kw.job` for one job, `kw.step`
 * for one step attempt inside it, and `kw.run` for a whole run, from when it
 * started to when it ended, recorded as it ends.
 */
export interface Span {
  setAttribute?(key: string, value: string | number | boolean): void;
  recordError?(error: unknown): void;
  end(): void;
}
/** An OpenTelemetry-compatible tracer; `otelTracer` in ./ops adapts OpenTelemetry's. Attributes carry IDs, never payloads. */
export interface Tracer {
  startSpan(name: string, attributes: Record<string, string | number | boolean>, options?: { parent?: Span; startTime?: number }): Span;
}
/** Metrics hooks. */
export interface Metrics {
  counter(name: string, value: number, attributes?: Record<string, string>): void;
  histogram(name: string, value: number, attributes?: Record<string, string>): void;
  /**
   * A level as it is now: queue depth (`kw.queue.due`, `.delayed`,
   * `.leased`, `.expired`, `.oldest_due_ms`), open runs by status
   * (`kw.runs.open`) and each tenant's lag (`kw.queue.tenant_lag_ms`).
   * `work()` reports them every `metricsEveryMs`; `runtime.observe()` does it once.
   */
  gauge?(name: string, value: number, attributes?: Record<string, string>): void;
}

/**
 * Options for {@link createRuntime}: the host's storage, queue and credentials
 * adapters, extra handlers, limits and hooks.
 */
export interface RuntimeOptions {
  storage: StorageAdapter;
  queue: QueueAdapter;
  credentials?: CredentialsAdapter;
  /** Step manifests. Defaults to the built-in steps, `BUILT_IN_STEPS`. */
  registry?: StepRegistry;
  /** Handlers by step type, added to the built-in logic handlers. */
  handlers?: Record<string, StepHandler>;
  /** Dry-run sample outputs by step type. */
  samples?: Record<string, SampleHandler>;
  /** Limits for every tenant, or per tenant. */
  limits?: Partial<Limits> | ((tenantId: string) => Partial<Limits>);
  /** Host constants, readable as `{{env.NAME}}`. */
  env?: Record<string, unknown>;
  /**
   * The `env` names whose values are secret: redacted like secrets
   * wherever a run shows them — outputs, events, errors and logs.
   */
  redactEnv?: readonly string[];
  /** The steps a tenant may use. Checked when a run starts. */
  allowedSteps?: (tenantId: string) => readonly string[] | null | Promise<readonly string[] | null>;
  /**
   * The host's pause switch for a whole workflow or tenant, asked
   * before each step and each schedule tick. While it says yes, runs hold
   * before their next step — paused, keeping their place and their waits —
   * and schedule ticks wait, then follow the missed-schedule policy.
   * Turn it off, then call `resumeHeld()`.
   */
  paused?: (tenantId: string, workflowId: string) => boolean | Promise<boolean>;
  /**
   * Called before a run is queued; throw `QuotaError` to refuse it.
   * `source` says what started it, so a host can gate new starts — schedule
   * ticks, say — without refusing what runs already in flight start: their
   * replays, re-runs, error paths and sub-workflows, which name their run.
   * Return `{ hostRef }` to tie the run to something of the host's — a
   * meter reservation — for the runs it starts itself, schedule ticks
   * included: it replaces the `hostRef` the start gave.
   */
  beforeStart?: (info: StartInfo) => void | { hostRef?: string } | Promise<void | { hostRef?: string }>;
  /** How long a repeated idempotency key returns the first run. Default 24 hours. */
  dedupeMs?: number;
  /** Most steps one tenant runs at once. */
  tenantConcurrency?: number | ((tenantId: string) => number);
  /**
   * Dedicated workers: pools of tenants, by pool name. A worker
   * started with `work({ pool })` serves only that pool's tenants, and the
   * shared workers — started without a pool — never serve a pinned tenant.
   * Needs a queue that honours tenant filters (`QueueAdapter.tenantFilter`).
   */
  pools?: Record<string, readonly string[]>;
  /** Most steps one workflow runs at once, on top of the tenant's cap. Unset means no cap of its own. */
  workflowConcurrency?: number | ((tenantId: string, workflowId: string) => number | undefined);
  /**
   * Checks a decision's answers against the approval's decision form
   *. Defaults to the built-in check of required fields, types,
   * options and limits; a host can use the forms package's own validation.
   */
  checkDecision?: (form: DecisionForm, values: unknown, decision: 'approved' | 'rejected') => { values: Record<string, unknown>; issues: DecisionIssue[] };
  /**
   * Per-tenant limits on what arrives from outside — webhooks, resume
   * tokens and decisions, app events and starts — checked before anything is
   * queued; a refusal throws `RateLimitError`.
   */
  inboundLimit?: InboundLimit;
  /**
   * The definition a Run workflow step runs, by workflow ID and
   * version number, or `'active'`. Without it, only the active version can be
   * run — by `'active'`, or by its number.
   */
  loadWorkflow?: (tenantId: string, workflowId: string, version: number | 'active') => WorkflowDefinition | null | undefined | Promise<WorkflowDefinition | null | undefined>;
  /** A business calendar the host keeps, by the name a workflow's `settings.calendar` gives. */
  calendars?: (tenantId: string, name: string) => BusinessCalendar | null | undefined | Promise<BusinessCalendar | null | undefined>;
  /**
   * Sends an approval's tokens and links to its approvers, once the
   * wait is saved. The only place tokens appear: events carry who and why,
   * never a token. Awaited; one that throws is logged, and the approvers can
   * still decide through `decide()` or a reminder.
   */
  deliverApproval?: (delivery: ApprovalDelivery) => void | Promise<void>;
  /** Builds approve and reject links from a resume token. */
  approvalLink?: (info: { token: string; decision: 'approved' | 'rejected'; tenantId: string; runId: string }) => string;
  /**
   * Personal data not to keep: paths like `form.phone` whose values
   * are replaced with a SHA-256 hash when a run finishes. A finished run with
   * hashed values can't be retried or replayed.
   */
  dontStore?: readonly string[] | ((run: { tenantId: string; workflowId: string }) => readonly string[] | null | undefined);
  /**
   * Receives an audit event for every run action, activation and data
   * export or deletion. Awaited; a sink that throws is logged and
   * doesn't undo the action.
   */
  audit?: (event: AuditEvent) => void | Promise<void>;
  /**
   * How many times a job may be delivered before its run fails with
   * `run.poison`: a job that keeps failing outside its step — a save
   * the database refuses, an error after the step finished — would otherwise
   * repeat its step for ever. Default 20, about 15 minutes of backoff.
   */
  maxDeliveries?: number;
  clock?: Clock;
  logger?: Logger;
  tracer?: Tracer;
  metrics?: Metrics;
}

/**
 * What started a run (`beforeStart`): a trigger — `manual`, `form`,
 * `webhook`, `schedule`, `event` (an app event, `emit()`), `email` or
 * `record` (a polled record change) — or a run already there: a `replay` or
 * `rerun` of it, its `errorPath` workflow, or a `subworkflow` it calls.
 */
export type StartSource = 'manual' | 'form' | 'webhook' | 'schedule' | 'event' | 'email' | 'record' | 'replay' | 'rerun' | 'errorPath' | 'subworkflow';

/** What `beforeStart` is told about a run about to be queued. */
export interface StartInfo {
  tenantId: string;
  workflowId: string;
  mode: RunMode;
  source: StartSource;
  /** The run a replay repeats. */
  replayOf?: string;
  /** The run a re-run starts again from. */
  rerunOf?: RunRecord['rerunOf'];
  /** The failed run an error-path run handles. */
  errorPathOf?: string;
  /** The run, and its step, a sub-workflow was called from. */
  parent?: RunRecord['parent'];
  /** The `hostRef` the start gave, if any. */
  hostRef?: string;
}

const TRIGGER_SOURCES: Record<string, StartSource> = {
  'trigger.manual': 'manual',
  'trigger.form': 'form',
  'trigger.webhook': 'webhook',
  'trigger.schedule': 'schedule',
  'trigger.event': 'event',
  'trigger.email': 'email',
  'trigger.record': 'record',
};

/**
 * Options for starting a run: its tenant, mode and idempotency key, and for
 * test runs, pinned outputs and wait outcomes.
 */
export interface StartOptions {
  tenantId: string;
  /**
   * What started the run, for `beforeStart`. The runtime's own webhook,
   * schedule, event, email and record paths say so; a replay, re-run, error
   * path or sub-workflow is known by its run. Otherwise it's the trigger's:
   * `form` for a form trigger, `manual` for a manual start.
   */
  source?: StartSource;
  /**
   * The host's own reference for the run, opaque to the runtime: kept on
   * the run and on every one of its events, `run.queued` first. At most 200 characters. Runs this one starts — replays, error
   * paths, sub-workflows — don't inherit it; `beforeStart` can give them one.
   */
  hostRef?: string;
  /** A repeat within the dedupe window returns the first run. */
  idempotencyKey?: string;
  mode?: RunMode;
  testMode?: TestMode;
  /** Test runs: the outcome to take at each approval or wait. */
  outcomes?: Record<string, string>;
  /** Test runs: outputs to use instead of running these steps. */
  pins?: Record<string, unknown>;
  /** Test runs: steps to pause before, holding the run's state until it continues or stops. */
  breakpoints?: readonly string[];
  /** Overrides the runtime's `allowedSteps` for this run. */
  allowedSteps?: readonly string[] | null;
  /** @internal */
  replayOf?: string;
  /** @internal */
  errorPathOf?: string;
  /** @internal */
  parent?: RunRecord['parent'];
  /** @internal */
  rerunOf?: RunRecord['rerunOf'];
  /** @internal A batch's run, opened by flow control. */
  batchOf?: boolean;
  /** @internal When the run's first job is due. */
  notBefore?: number;
  /**
   * The submission came from a form's preview, not a real user.
   * When the workflow's form trigger ignores preview submissions (its
   * `skipTests`, on by default), no step runs: the run is recorded as a
   * test run that ended `filtered`, so it never counts as usage.
   */
  preview?: boolean;
  /** @internal A preview submission the trigger ignores. */
  previewIgnored?: boolean;
  /**
   * Keys of the run's data subjects — a person, a form submission — so their
   * runs can be found (`list(…, { subject })`) and erased together
   * (`eraseSubject`). At most 20, each at most 200 characters.
   */
  subjects?: readonly string[];
}

/**
 * An approval to send to its approvers: each one's single-use token,
 * and approve and reject links when the host builds them (`approvalLink`).
 * Tokens reach this hook only — never an event, a log or storage, which
 * keeps only their hashes. `kind` says why: a new request, a reminder for
 * those who haven't decided, or an escalation.
 */
export interface ApprovalDelivery {
  kind: 'requested' | 'reminded' | 'escalated';
  tenantId: string;
  runId: string;
  workflowId: string;
  nodeId: string;
  waitId: string;
  message?: string;
  deadline?: string;
  form?: DecisionForm;
  /** Who to send to, each with their own token: a decision made with it is recorded as theirs. */
  to: Array<{ approver: string; token: string; links?: { approve: string; reject: string } }>;
}

/** Receives run events from `runtime.on()` as they happen. */
export type EventListener = (event: RunEvent) => void;

const NOOP_LOGGER: Logger = { debug() {}, info() {}, warn() {}, error() {} };
/** A workflow's priority as a job's. */
const PRIORITY = { low: -1, normal: 0, high: 1 } as const;
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
let idSeq = 0;
const randomPart = (bytes = 8) => {
  const a = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
};
const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(++idSeq % 1296).toString(36).padStart(2, '0')}${randomPart(4)}`;
/**
 * A resume token: random, with the time it expires after a dot, so
 * a link used after its request has expired — and its hash is gone — can
 * say so. The suffix only picks the message; the hash is what resumes.
 */
const newToken = (expires: Date | string | undefined) => `kwt_${randomPart(24)}.${Math.floor(new Date(expires ?? 0).getTime() / 1000).toString(36)}`;
const expiredError = (at: number) => new TokenError('token.expired', `This link expired on ${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC; ask for a new one`);
/** A job being worked: acked by the save that records its work, and dropped when its lease is lost. */
interface Work {
  job: LeasedJob;
  lost: boolean;
  acked: boolean;
  controller?: AbortController;
  /** The job's span, the parent of its step's. */
  span?: Span;
}

const isRef = (v: unknown): v is { $ref: string } => !!v && typeof v === 'object' && typeof (v as { $ref?: unknown }).$ref === 'string' && Object.keys(v as object).length === 1;

interface Loaded {
  def: WorkflowDefinition;
  index: GraphIndex;
  bodies: Map<string, Set<string>>;
  /** Steps reachable from each step, filled as parallel branches ask. */
  reach: Map<string, Set<string>>;
}

/** The runtime {@link createRuntime} returns. */
export type Runtime = ReturnType<typeof createRuntime>;

/**
 * Creates a workflow runtime over the host's storage and queue: it starts,
 * runs, waits, retries and inspects runs. Steps run when the host
 * calls `work()` or `drain()`.
 */
export function createRuntime(options: RuntimeOptions) {
  const { storage, queue } = options;
  const registry = options.registry ?? createStepRegistry();
  const handlers: Record<string, StepHandler> = { ...CORE_HANDLERS, ...options.handlers };
  const clock = options.clock ?? systemClock;
  const log = options.logger ?? NOOP_LOGGER;
  const dedupeMs = options.dedupeMs ?? 86_400_000;
  const listeners = new Map<string, Set<EventListener>>();
  const definitions = new Map<string, Loaded>();
  const controllers = new Map<string, AbortController>();
  /** The tenant of each run a step is executing for, so deleting a tenant can stop them. */
  const tenantOf = new Map<string, string>();
  const refreshes = new Map<string, Promise<Connection>>();
  /** The secret env values, remembered by every step as its run's secrets are. */
  const envSecretValues = envSecrets(options.env, options.redactEnv);
  const maxDeliveries = Math.max(1, options.maxDeliveries ?? 20);
  /** The job each loaded run is being worked for, so its save can ack it. */
  const working = new WeakMap<StoredRun, Work>();
  /** Jobs being worked, by job ID, so a lost lease can stop its step. */
  const works = new Map<string, Work>();
  /** Whether saves queue their own jobs, in one transaction. */
  const outbox = !!storage.outbox && storage.outbox === queue;
  const bornAt = clock.now();
  /** When `sweep()` last finished, for `health()`. */
  let lastSweep: number | null = null;
  /** Each running worker loop's last pass, in real ms, for `liveness()`. */
  const loops = new Map<symbol, { at: number; pollMs: number }>();

  const nowIso = () => new Date(clock.now()).toISOString();
  const limitsFor = (tenantId: string): Limits => {
    const l = typeof options.limits === 'function' ? options.limits(tenantId) : options.limits;
    return { ...DEFAULT_LIMITS, ...(l ?? {}) };
  };

  /* ------------------------------ events ------------------------------ */

  /** Refuses a request from outside past the tenant's limit, before anything is queued. */
  async function inbound(r: InboundRequest): Promise<void> {
    if (!options.inboundLimit) return;
    const v = await options.inboundLimit(r);
    if (!verdictAllows(v)) throw new RateLimitError(retryAfter(v));
  }

  /** Who did it: an actor, a host user ID, or the host itself. */
  const actorOf = (by: string | Actor | undefined): Actor => (by && typeof by === 'object' ? by : by && by !== 'host' ? { type: 'user', id: by } : { type: 'api', id: 'host' });

  async function audit(tenantId: string, by: string | Actor | undefined, action: AuditAction, target: AuditEvent['target'], data?: Record<string, unknown>): Promise<void> {
    if (!options.audit) return;
    try {
      await options.audit({ schema: 'kw.audit/1', id: newId('aud'), at: nowIso(), tenantId, actor: actorOf(by), action, target, ...(data ? { data } : {}) });
    } catch (e) {
      log.error('The audit sink failed', { action, tenantId, error: String(e) });
    }
  }
  const runTarget = (run: RunRecord): AuditEvent['target'] => ({ type: 'run', id: run.id, workflowId: run.workflowId });

  function event(run: RunRecord, type: RunEventType, nodeId?: string, data?: Record<string, unknown>): RunEvent {
    return {
      schema: 'kw.run-event/1',
      id: newId('evt'),
      type,
      at: nowIso(),
      tenantId: run.tenantId,
      runId: run.id,
      workflowId: run.workflowId,
      version: run.version,
      ...(nodeId ? { nodeId } : {}),
      ...(data ? { data } : {}),
      ...(run.hostRef ? { hostRef: run.hostRef } : {}),
    };
  }

  /** Sends events to subscribers after they are saved. A subscriber can't block or break a run. */
  function publish(events: RunEvent[]): void {
    for (const e of events) {
      for (const set of [listeners.get(e.type), listeners.get('*')]) {
        for (const fn of set ?? []) {
          queueMicrotask(() => {
            try {
              const r = fn(clone(e)) as unknown;
              // An async listener that rejects is logged too, never an unhandled rejection (OBS-02).
              if (r && typeof (r as Promise<unknown>).then === 'function') (r as Promise<unknown>).then(undefined, (err: unknown) => log.error('An event listener failed', { type: e.type, error: String(err) }));
            } catch (err) {
              log.error('An event listener threw', { type: e.type, error: String(err) });
            }
          });
        }
      }
      options.metrics?.counter('kw.events', 1, { type: e.type });
    }
  }

  /** Hands an approval's tokens to the host. A hook that throws doesn't undo the wait. */
  async function deliver(d: ApprovalDelivery): Promise<void> {
    if (!options.deliverApproval) {
      if (d.to.length) log.warn('An approval was requested, but no deliverApproval hook sends its links; decide it with runtime.decide()', { runId: d.runId, nodeId: d.nodeId });
      return;
    }
    try {
      await options.deliverApproval(d);
    } catch (e) {
      log.error('The deliverApproval hook failed', { runId: d.runId, nodeId: d.nodeId, error: String(e) });
    }
  }

  function on(type: RunEventType | '*', fn: EventListener): () => void {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type)!.add(fn);
    return () => listeners.get(type)!.delete(fn);
  }

  /* ---------------------------- definitions ---------------------------- */

  async function load(run: RunRecord): Promise<Loaded> {
    const key = `${run.tenantId}\u0000${run.definitionHash}`;
    const cached = definitions.get(key);
    if (cached) return cached;
    const stored = await storage.getDefinition(run.tenantId, run.definitionHash);
    if (!stored) throw new Error(`Definition ${run.definitionHash} is missing from storage`);
    const def = migrate(stored, registry).definition;
    const index = indexGraph(def);
    const bodies = new Map(def.nodes.filter((n) => isLoopType(n.type)).map((n) => [n.id, loopBody(def, n.id, index)]));
    const loaded = { def, index, bodies, reach: new Map<string, Set<string>>() };
    definitions.set(key, loaded);
    return loaded;
  }

  /* ------------------------------ starting ------------------------------ */

  /** A run's subject keys, checked: text, at most 20, each at most 200 characters, each once. */
  function subjectsOf(keys: readonly string[]): string[] {
    const out = [...new Set(keys.map((k) => String(k)))];
    if (out.length > 20 || out.some((k) => !k || k.length > 200)) throw new RunStateError('A run takes up to 20 subject keys, each 1 to 200 characters');
    return out;
  }

  /** Refuses a definition too large to start or activate, before it is parsed or checked. */
  function checkDefinitionSize(input: unknown, limits: Limits): void {
    if (jsonBytes(input) > limits.definitionBytes) throw new LimitError(`The workflow is over ${limits.definitionBytes} bytes (limits.definitionBytes)`, 'limit.definition');
  }

  /** A run's saved size, in bytes of JSON: its record and state, without the secrets kept in memory. */
  function stateBytes(stored: StoredRun): number {
    const { secretsUsed: _s, ...state } = stored.state;
    void _s;
    return jsonBytes(stored.run) + jsonBytes(state);
  }

  /** What `beforeStart` is told: what started the run, and the run it came from, if any. */
  function startInfo(tenantId: string, definition: WorkflowDefinition, mode: RunMode, o: StartOptions): StartInfo {
    const trigger = definition.nodes.find((n) => registry.get(n.type)?.trigger);
    const source: StartSource = o.replayOf
      ? 'replay'
      : o.rerunOf
        ? 'rerun'
        : o.errorPathOf
          ? 'errorPath'
          : o.parent
            ? 'subworkflow'
            : (o.source ?? (trigger && (TRIGGER_SOURCES[trigger.type] ?? (registry.get(trigger.type)?.event ? 'event' : undefined))) ?? 'manual');
    return {
      tenantId,
      workflowId: definition.id,
      mode,
      source,
      ...(o.replayOf ? { replayOf: o.replayOf } : {}),
      ...(o.rerunOf ? { rerunOf: o.rerunOf } : {}),
      ...(o.errorPathOf ? { errorPathOf: o.errorPathOf } : {}),
      ...(o.parent ? { parent: o.parent } : {}),
      ...(o.hostRef !== undefined ? { hostRef: o.hostRef } : {}),
    };
  }

  /** A host reference for a run: a string of 1 to 200 characters. */
  function hostRefOf(ref: unknown): string | undefined {
    if (ref === undefined || ref === null) return undefined;
    if (typeof ref !== 'string' || !ref || ref.length > 200) throw new RunStateError('A run’s hostRef is a string of 1 to 200 characters');
    return ref;
  }

  async function start(input: unknown, raw: unknown, o: StartOptions): Promise<RunRecord> {
    return (await startDetailed(input, raw, o)).run;
  }

  /** Like start(), and says whether the run is new or an earlier one for the same idempotency key. */
  async function startDetailed(input: unknown, raw: unknown, o: StartOptions): Promise<{ run: RunRecord; created: boolean }> {
    const tenantId = o.tenantId;
    if (!tenantId) throw new Error('start() needs a tenantId');
    const mode: RunMode = o.mode ?? 'production';
    const limits = limitsFor(tenantId);
    checkDefinitionSize(input, limits);
    const { definition } = migrate(input, registry);
    const allowed = o.allowedSteps !== undefined ? o.allowedSteps : await options.allowedSteps?.(tenantId);
    const errors = validate(definition, { registry, allowedSteps: allowed ?? null }).issues.filter((i) => i.level === 'error');
    if (errors.length) throw new InvalidDefinitionError(errors);
    if (jsonBytes(raw) > limits.payloadBytes) throw new LimitError(`The trigger payload is over ${limits.payloadBytes} bytes (limits.payloadBytes)`, 'limit.payload');
    // A manual start's input form (CAT-04): only input that fits it starts a run, numbers as numbers. An error path's input is the failed run's.
    const form = definition.nodes.find((n) => n.type === 'trigger.manual')?.settings?.form as DecisionForm | undefined;
    if (form && !o.replayOf && !o.rerunOf && !o.errorPathOf) {
      const c = checkDecisionValues(form, raw);
      if (c.issues.length) throw new InputError(c.issues);
      raw = { ...(raw as object), ...c.values };
    }
    // A preview submission the form trigger ignores (CAT-01) runs nothing: a test run, filtered at once.
    if (o.preview && !o.previewIgnored && definition.nodes.some((n) => n.type === 'trigger.form' && n.settings?.skipTests !== false)) {
      return startDetailed(definition, raw, { tenantId, ...(o.idempotencyKey ? { idempotencyKey: o.idempotencyKey } : {}), mode: 'test', testMode: 'dry', previewIgnored: true });
    }
    const ignored = !!o.previewIgnored;
    // Flow control (RUN-35) shapes production runs; test runs, replays and error paths start at once.
    const flow = mode === 'production' && !o.replayOf && !o.errorPathOf ? definition.settings?.flow : undefined;
    if (flow && (flow.throttle || flow.debounce || flow.steps?.length) && !storage.bump) {
      throw new InvalidDefinitionError([{ code: 'feature.unsupported', message: 'Throttles and debounce need a storage adapter that counts (StorageAdapter.bump)' }]);
    }
    if (flow?.batch && !o.batchOf) return batchStart(definition, raw, o, flow.batch);
    let hostRef = hostRefOf(o.hostRef);
    if (options.beforeStart) {
      const said = await options.beforeStart(startInfo(tenantId, definition, mode, o));
      if (said && typeof said === 'object' && 'hostRef' in said) hostRef = hostRefOf(said.hostRef) ?? hostRef;
    }

    const hash = definitionHash(definition);
    await storage.putDefinition(tenantId, hash, definition);
    const trigger = definition.nodes.find((n) => registry.get(n.type)?.trigger)!;
    // Debounce (RUN-35): this run's number among runs with its key; it runs only if none comes after it in time.
    let debounce: { key: string; n: number } | undefined;
    let notBefore = o.notBefore;
    if (flow?.debounce) {
      const key = flowKey(tenantId, 'debounce', definition.id, flowKeyValue(flow.debounce.key, trigger.id, raw));
      debounce = { key, n: await storage.bump!(key, 1, (flow.debounce.seconds + 3600) * 1000) };
      notBefore = clock.now() + flow.debounce.seconds * 1000;
    }
    const priority = PRIORITY[flow?.priority ?? 'normal'];
    const run: RunRecord = {
      id: newId('run'),
      tenantId,
      workflowId: definition.id,
      version: definition.version ?? null,
      definitionHash: hash,
      schemaVersion: definition.schemaVersion,
      runtimeVersion: RUNTIME_VERSION,
      mode,
      ...(mode === 'test' ? { testMode: o.testMode ?? 'dry' } : {}),
      status: ignored ? 'filtered' : 'queued',
      input: clone(raw ?? {}),
      trigger: { nodeId: trigger.id, type: trigger.type },
      ...(o.idempotencyKey ? { idempotencyKey: o.idempotencyKey } : {}),
      ...(o.replayOf ? { replayOf: o.replayOf } : {}),
      ...(o.errorPathOf ? { errorPathOf: o.errorPathOf } : {}),
      ...(o.parent ? { parent: o.parent } : {}),
      ...(o.rerunOf ? { rerunOf: o.rerunOf } : {}),
      ...(o.subjects?.length ? { subjects: subjectsOf(o.subjects) } : {}),
      ...(hostRef ? { hostRef } : {}),
      ...(priority ? { priority } : {}),
      queuedAt: nowIso(),
      ...(ignored ? { endedAt: nowIso() } : {}),
      activeMs: 0,
      steps: {},
    } as RunRecord;
    const state: RunState = {
      next: ignored ? null : { nodeId: trigger.id },
      data: {},
      vars: {},
      loops: [],
      executed: 0,
      attempt: 0,
      ...(mode === 'test' ? { test: { outcomes: o.outcomes ?? {}, pins: o.pins ?? {}, ...(o.breakpoints?.length ? { breakpoints: [...o.breakpoints] } : {}) } } : {}),
      ...(debounce ? { flow: { debounce } } : {}),
    };
    const events = [event(run, 'run.queued', undefined, { mode, trigger: trigger.type })];
    if (ignored) events.push(event(run, 'run.filtered', undefined, { reason: 'preview' }));
    const first: OutboxJob = { job: job(run), ...(notBefore !== undefined ? { runAt: notBefore } : {}) };
    const created = await storage.createRun(run, state, events, dedupeMs, outbox && !ignored ? { enqueue: [first] } : undefined);
    if (!created.created) {
      // A repeated delivery doesn't count as a later run.
      if (debounce) await storage.bump!(debounce.key, -1, (flow!.debounce!.seconds + 3600) * 1000);
      return created;
    }
    if (!outbox && !ignored) await queue.enqueue(first.job, first.runAt);
    publish(events);
    options.metrics?.counter('kw.runs.started', 1, { mode });
    return { run, created: true };
  }

  const workflowCapOf = (run: RunRecord): { workflowCap?: number } => {
    const c = typeof options.workflowConcurrency === 'function' ? options.workflowConcurrency(run.tenantId, run.workflowId) : options.workflowConcurrency;
    return c && c > 0 ? { workflowCap: Math.floor(c) } : {};
  };

  const job = (run: RunRecord, extra: Partial<LeasedJob> = {}) => ({
    kind: 'advance' as const,
    tenantId: run.tenantId,
    runId: run.id,
    // Printable, so every queue adapter can store it.
    workflowKey: `${encodeURIComponent(run.tenantId)}/${encodeURIComponent(run.workflowId)}`,
    ...workflowCapOf(run),
    ...(run.priority ? { priority: run.priority } : {}),
    ...extra,
  });

  /* ------------------------------ processing ------------------------------ */

  /* ---------------------------- flow control (RUN-35) ---------------------------- */

  /** A counter key: the tenant first, so deleting a tenant removes its counters. */
  const flowKey = (tenantId: string, kind: string, ...parts: string[]) => [tenantId, kind, ...parts].join('\u0001');

  /** A throttle's, debounce's or batch's key, rendered against the trigger's output; empty without one. */
  function flowKeyValue(template: string | undefined, triggerId: string, input: unknown): string {
    if (!template) return '';
    try {
      return renderTemplate(template, { scope: buildScope({ steps: { [triggerId]: input }, vars: {}, run: { id: '', version: null, mode: 'production' }, env: options.env ?? {}, secrets: {} }) });
    } catch {
      return '';
    }
  }

  /**
   * Whether a queued run may start: not when a later run with its debounce
   * key came along (it ends filtered), nor when its throttle's window is
   * full (it waits for the next one). A batch's run records how many
   * triggers it took.
   */
  async function mayStart(stored: StoredRun, loaded: Loaded, events: RunEvent[]): Promise<boolean> {
    const { run, state } = stored;
    const flow = run.mode === 'production' && !run.replayOf && !run.errorPathOf ? loaded.def.settings?.flow : undefined;
    if (!flow || !storage.bump) return true;
    const deb = state.flow?.debounce;
    if (deb && flow.debounce && (await storage.bump(deb.key, 0, (flow.debounce.seconds + 3600) * 1000)) > deb.n) {
      events.push(event(run, 'flow.debounced', undefined, { by: 'a later run' }));
      await finish(stored, loaded, events, 'filtered');
      return false;
    }
    if (flow.throttle) {
      const span = flow.throttle.seconds * 1000;
      const win = Math.floor(clock.now() / span);
      const key = flowKey(run.tenantId, 'throttle', run.workflowId, flowKeyValue(flow.throttle.key, run.trigger.nodeId, run.input), String(win));
      if ((await storage.bump(key, 1, span * 2)) > flow.throttle.limit) {
        const until = (win + 1) * span;
        if (!state.flow?.throttled) events.push(event(run, 'flow.throttled', undefined, { scope: 'workflow', until: new Date(until).toISOString() }));
        state.flow = { ...state.flow, throttled: true };
        await commit(stored, events, undefined, true, [{ job: job(run), runAt: until }]);
        return false;
      }
    }
    const items = flow.batch ? (run.input as { items?: unknown[] }).items : undefined;
    if (Array.isArray(items)) events.push(event(run, 'flow.batched', undefined, { count: items.length }));
    return true;
  }

  /** The first step limit this step is over, and when its window has room. */
  async function stepLimit(run: RunRecord, loaded: Loaded, node: WorkflowNode): Promise<{ scope: string; until: number } | null> {
    const rules = loaded.def.settings?.flow?.steps;
    if (!rules?.length || !storage.bump) return null;
    for (const r of rules) {
      const hit = r.connection ? node.settings?.connection === r.connection : !!r.provider && node.type.split('.')[0] === r.provider;
      if (!hit) continue;
      const span = r.seconds * 1000;
      const win = Math.floor(clock.now() / span);
      const scope = r.connection ? `connection:${r.connection}` : `provider:${r.provider}`;
      if ((await storage.bump(flowKey(run.tenantId, 'steps', scope, String(span), String(win)), 1, span * 2)) > r.limit) return { scope, until: (win + 1) * span };
    }
    return null;
  }

  /**
   * Batching: a trigger joins the open batch for its key and window
   * — a queued run whose trigger output is `{ items }`, due when the window
   * ends — or opens one. A full batch opens the next.
   */
  async function batchStart(definition: WorkflowDefinition, raw: unknown, o: StartOptions, b: NonNullable<FlowControl['batch']>): Promise<{ run: RunRecord; created: boolean }> {
    const span = b.seconds * 1000;
    const win = Math.floor(clock.now() / span);
    const trigger = definition.nodes.find((n) => registry.get(n.type)?.trigger)!;
    const key = flowKeyValue(b.key, trigger.id, raw);
    const limits = limitsFor(o.tenantId);
    // A repeated delivery joins no batch twice (RUN-13).
    // Counted rather than claimed where the storage counts, so an item that couldn't be added gives its claim back (G-30).
    const itemKey = o.idempotencyKey ? flowKey(o.tenantId, 'batch-item', definition.id, o.idempotencyKey) : null;
    const fresh = !itemKey || (storage.bump ? (await storage.bump(itemKey, 1, dedupeMs)) === 1 : await storage.claimOnce(itemKey, dedupeMs));
    try {
      return await joinBatch();
    } catch (e) {
      if (itemKey && fresh && storage.bump) await storage.bump(itemKey, -1, dedupeMs).catch(() => undefined);
      throw e;
    }

    async function joinBatch(): Promise<{ run: RunRecord; created: boolean }> {
      for (let part = 0; part < 1000; part++) {
        const r = await startDetailed(definition, { items: [raw] }, { ...o, idempotencyKey: `batch:${key}:${win}:${part}`, batchOf: true, notBefore: (win + 1) * span });
        if (r.created || !fresh) return { run: r.run, created: r.created && fresh };
        let added = false;
        const run = await act(o.tenantId, r.run.id, (s) => {
          const items = (s.run.input as { items?: unknown[] }).items;
          if (s.run.status !== 'queued' || !Array.isArray(items) || items.length >= b.size || jsonBytes([...items, raw]) > limits.payloadBytes) return null;
          items.push(clone(raw));
          added = true;
          return [];
        });
        if (added) return { run, created: false };
      }
      throw new LimitError('Too many batches are open at once', 'limit.batch');
    }
  }

  /**
   * Saves, then publishes the events. False when another save won. A
   * worker's save of a parallel run (`worker`) is carried onto a newer save
   * that only ended a branch's wait or changed a pending wait.
   */
  async function commit(stored: StoredRun, events: RunEvent[], deliveries?: ApprovalDelivery[], worker = false, jobs: OutboxJob[] = []): Promise<boolean> {
    const w = working.get(stored);
    // Another worker holds this job now (G-03): whatever this one did is dropped.
    if (w?.lost) return false;
    // Each limit the run reached is an event of its own (RUN-37).
    const limits = new Set(events.map((e) => (e.data?.error as { code?: string } | undefined)?.code).filter((c) => c?.startsWith('limit.') && !events.some((e) => e.type === 'limit.reached' && e.data?.limit === c)));
    for (const limit of limits) events.push(event(stored.run, 'limit.reached', events.find((e) => (e.data?.error as { code?: string } | undefined)?.code === limit)?.nodeId, { limit }));
    const secrets = stored.state.secretsUsed ?? [];
    const safeEvents = redact(events, secrets);
    for (let tries = 0; ; tries++) {
      // Secret values stay in this process: saved state never holds them (TEN-07).
      const { secretsUsed: _secrets, ...state } = stored.state;
      void _secrets;
      // With an outbox the jobs, and the ack of the job being worked, commit with the save (G-02).
      const write = outbox ? { enqueue: jobs, ...(w && !w.acked ? { ack: w.job } : {}) } : undefined;
      if (await storage.saveRun({ ...stored, run: redact(stored.run, secrets), state: redact(state, secrets) }, safeEvents, write)) {
        stored.rev++;
        if (write?.ack) w!.acked = true;
        publish(safeEvents);
        for (const d of deliveries ?? []) await deliver(d);
        // Without an outbox, a crash here leaves the run without its job until runtime.sweep() finds it.
        if (!outbox) for (const j of jobs) await queue.enqueue(j.job, j.runAt);
        return true;
      }
      const parallel = stored.state.branches?.length || stored.run.waits?.length || stored.state.resumes;
      const fresh = worker && tries < 3 ? await storage.getRun(stored.run.tenantId, stored.run.id) : null;
      // Paused while this worker ran its step (G-30): the step's result is kept, and the run stays paused where it got to.
      if (fresh && fresh.run.status === 'paused' && stored.run.status !== 'paused' && (fresh.state.tick ?? 0) === (stored.state.tick ?? 0) - 1) {
        if (!FINAL_STATUSES.includes(stored.run.status)) {
          (stored.state as RunState & { pausedFrom?: RunStatus }).pausedFrom = stored.run.status === 'queued' ? 'running' : stored.run.status;
          stored.run.status = 'paused';
          jobs = jobs.filter((j) => j.job.kind !== 'advance');
        }
        stored.rev = fresh.rev;
        continue;
      }
      const r = fresh && parallel && rebase(stored, fresh);
      if (!r) return false;
      // A rebase woke a parallel run its worker had set waiting (FLW-14): it needs a job once saved.
      if (r.wake && !jobs.some((j) => j.job.kind === 'advance')) jobs = [...jobs, { job: job(stored.run) }];
    }
  }

  /**
   * Works one job. Never throws: a failure releases the job to be tried
   * again with a backoff, until `maxDeliveries` fails its run. A job
   * whose lease was lost meanwhile is left to the worker holding it.
   */
  async function processJob(j: LeasedJob): Promise<void> {
    const span = options.tracer?.startSpan('kw.job', { 'kw.tenant': j.tenantId, 'kw.run': j.runId, 'kw.job.kind': j.kind, 'kw.job.deliveries': j.deliveries });
    const w: Work = { job: j, lost: false, acked: false, span };
    works.set(j.id, w);
    try {
      const stored = await storage.getRun(j.tenantId, j.runId);
      if (stored) {
        working.set(stored, w);
        if (j.deliveries > maxDeliveries) await poison(stored, w);
        else if (j.kind === 'wake' || j.kind === 'deadline') await wake(stored, j, w);
        else if (j.kind === 'remind' || j.kind === 'escalate') await nudge(stored, j, w);
        else await advance(stored);
      }
      if (!w.lost && !w.acked) await queue.ack(j);
    } catch (err) {
      span?.recordError?.(err);
      if (!w.lost) {
        log.error('A job failed; it will be retried', { tenantId: j.tenantId, runId: j.runId, deliveries: j.deliveries, error: String(err) });
        try {
          await queue.release(j, clock.now() + Math.min(60_000, 1000 * 2 ** Math.min(j.deliveries, 6)));
        } catch (e) {
          // The lease runs out and the job comes back anyway.
          log.error('A failed job couldn’t be released', { runId: j.runId, error: String(e) });
        }
      }
    } finally {
      works.delete(j.id);
      span?.end();
    }
  }

  /**
   * A job delivered more than `maxDeliveries` times: its run fails
   * with `run.poison` rather than repeat a step for ever. Saved from the
   * stored state, which did save before, so the failure itself can be saved.
   */
  async function poison(stored: StoredRun, w: Work): Promise<void> {
    const { run } = stored;
    options.metrics?.counter('kw.jobs.poison', 1, { kind: w.job.kind });
    log.error('A job kept failing; its run fails', { runId: run.id, deliveries: w.job.deliveries });
    if (FINAL_STATUSES.includes(run.status)) return;
    const error = { ...(stored.state.next ? { nodeId: stored.state.next.nodeId } : {}), code: 'run.poison', message: `The run’s job failed ${w.job.deliveries - 1} times outside its steps, so the run was stopped` };
    try {
      return await finish(stored, await load(run), [], 'failed', error);
    } catch (e) {
      log.error('A poisoned run couldn’t be failed the usual way', { runId: run.id, error: String(e) });
    }
    run.status = 'failed';
    run.endedAt = nowIso();
    run.waiting = undefined;
    delete run.waits;
    run.error = error;
    stored.state.next = null;
    await commit(stored, [event(run, 'run.failed', error.nodeId, { error })]);
  }

  /** A delay ended, or a deadline passed: continue the wait it was for, once. */
  async function wake(stored: StoredRun, j: LeasedJob, w?: Work): Promise<void> {
    if (!pendingWaits(stored.run).some((x) => x.id === j.waitId)) return;
    await act(
      stored.run.tenantId,
      stored.run.id,
      (s, jobs) => {
        const wait = pendingWaits(s.run).find((x) => x.id === j.waitId);
        if (!wait || !['waiting', 'paused', 'running'].includes(s.run.status)) return null;
        const by = j.kind === 'wake' ? 'time' : 'deadline';
        const events = [event(s.run, 'run.resumed', wait.nodeId, { by })];
        if (by === 'deadline' && wait.kind === 'approval') events.unshift(event(s.run, 'approval.expired', wait.nodeId, { waitId: wait.id, approver: wait.approver, ...(wait.votes ? { votes: wait.votes.length } : {}) }));
        // An approval that expires with some votes in passes them on (FLW-12).
        if (release(s, wait, wait.votes ? { by, payload: { votes: wait.votes } } : { by })) jobs.push({ job: job(s.run) });
        return events;
      },
      w
    );
  }

  async function advance(stored: StoredRun): Promise<void> {
    const { run } = stored;
    if (FINAL_STATUSES.includes(run.status) && stored.state.after) return afterEnd(stored);
    if (FINAL_STATUSES.includes(run.status) || run.status === 'paused' || run.status === 'waiting') return;
    // The host paused its workflow or tenant (RUN-16): the run holds here, before its next step. Dry test runs call nothing, so they go on.
    if (run.testMode !== 'dry' && (await options.paused?.(run.tenantId, run.workflowId))) {
      Object.assign(stored.state, { pausedFrom: run.status, held: true });
      run.status = 'paused';
      run.held = true;
      await commit(stored, [event(run, 'run.paused', undefined, { by: 'switch' })]);
      return;
    }
    const loaded = await load(run);
    const limits = limitsFor(run.tenantId);
    const events: RunEvent[] = [];
    const now = clock.now();
    if (run.status === 'queued') {
      if (!(await mayStart(stored, loaded, events))) return;
      run.status = 'running';
      run.startedAt ??= nowIso();
      events.push(event(run, 'run.started'));
    }
    const settings = loaded.def.settings ?? {};
    const totalLimit = Math.min(settings.limits?.totalSeconds ?? Infinity, limits.totalSeconds) * 1000;
    const activeLimit = Math.min(settings.limits?.activeSeconds ?? Infinity, limits.activeSeconds) * 1000;
    if (run.startedAt && now - Date.parse(run.startedAt) > totalLimit) {
      return finish(stored, loaded, events, 'timed_out', { code: 'limit.totalTime', message: `The run went over its total duration of ${Math.round(totalLimit / 3_600_000)} hours, waits included (limits.totalSeconds, or the workflow’s own limits)` });
    }
    if (run.activeMs > activeLimit) {
      return finish(stored, loaded, events, 'timed_out', { code: 'limit.activeTime', message: `The run went over its active time of ${Math.round(activeLimit / 60_000)} minutes (limits.activeSeconds, or the workflow’s own limits)` });
    }
    await runStep(stored, loaded, limits, events);
  }

  /** The step the run is on: run it, record the result, choose the next. */
  async function runStep(stored: StoredRun, loaded: Loaded, limits: Limits, events: RunEvent[]): Promise<void> {
    const { run, state } = stored;
    state.tick = (state.tick ?? 0) + 1;
    // Parallel branches take turns, one step each (FLW-14).
    if (state.branches) {
      const i = state.branches.findIndex((b) => isReady(b, state, clock.now()));
      if (i >= 0) runBranch(state, i);
      else if (!state.next) return settle(stored, loaded, events);
    }
    if (!state.next) return finish(stored, loaded, events, 'succeeded');
    const node = loaded.index.byId.get(state.next.nodeId);
    if (!node) return finish(stored, loaded, events, 'failed', { code: 'run.corrupt', message: `Step ${state.next.nodeId} is missing` });
    const manifest = registry.get(node.type);
    const from = state.next.from;
    const frame = state.loops[state.loops.length - 1];

    // The trigger: its output is the run's input.
    if (manifest?.trigger) {
      state.data[node.id] = run.input;
      run.steps[node.id] = { status: 'succeeded', port: 'out', attempts: [{ startedAt: nowIso(), endedAt: nowIso() }] };
      events.push(event(run, 'step.succeeded', node.id, { port: 'out', ms: 0 }));
      return proceed(stored, loaded, events, node, 'out');
    }
    if (node.disabled) {
      run.steps[node.id] = { status: 'skipped', skipReason: 'disabled', attempts: [] };
      events.push(event(run, 'step.skipped', node.id, { reason: 'disabled' }));
      return proceed(stored, loaded, events, node, manifest ? portsOf(manifest, node.settings)[0]?.id ?? 'out' : 'out');
    }
    if (!manifest) return finish(stored, loaded, events, 'failed', { nodeId: node.id, code: 'step.unknown', message: `Unknown step type ${node.type}` });
    if (state.executed >= limits.stepsPerRun) {
      return finish(stored, loaded, events, 'failed', { nodeId: node.id, code: 'limit.steps', message: `The run reached ${limits.stepsPerRun} steps (limits.stepsPerRun). Every pass of a loop counts${limits.countLoopIterations ? '; turn limits.countLoopIterations off to count later passes toward limits.loopStepsPerRun instead' : ''}, or raise limits.stepsPerRun` });
    }
    if ((state.loopExecuted ?? 0) >= limits.loopStepsPerRun) {
      return finish(stored, loaded, events, 'failed', { nodeId: node.id, code: 'limit.loopSteps', message: `The run reached ${limits.loopStepsPerRun} steps in loop passes (limits.loopStepsPerRun); raise it in the runtime’s limits` });
    }

    // A breakpoint (TST-12): a test run pauses before the step, holding its state, until it continues or stops.
    if (state.test?.breakpoints?.includes(node.id)) {
      if (state.test.released !== node.id) {
        state.test.pausedAt = node.id;
        (state as RunState & { pausedFrom?: RunStatus }).pausedFrom = 'running';
        run.status = 'paused';
        events.push(event(run, 'run.paused', node.id, { by: 'breakpoint' }));
        await commit(stored, events, undefined, true);
        return;
      }
      delete state.test.released;
    }

    // A failed step an operator skipped, with the output they entered (INS-10).
    if (state.skip?.nodeId === node.id) {
      const sk = state.skip;
      delete state.skip;
      const rec: StepRecord = run.steps[node.id] ?? { status: 'succeeded', attempts: [] };
      rec.status = 'succeeded';
      rec.port = sk.port;
      rec.output = clone(sk.output);
      rec.manual = { by: sk.by, at: nowIso() };
      delete rec.warning;
      run.steps[node.id] = rec;
      state.data[node.id] = clone(sk.output);
      events.push(event(run, 'step.succeeded', node.id, { manual: true, by: sk.by, port: sk.port, ms: 0 }));
      countStep(state, loaded, limits, node.id);
      return proceed(stored, loaded, events, node, sk.port);
    }

    // A step reached again in one run, outside a loop and not as a retry or a resume, would run twice (G-08):
    // only parallel branches meeting without a Merge get here, which validate() refuses where it can see them.
    const prior = run.steps[node.id];
    if (
      prior &&
      (prior.status === 'succeeded' || prior.status === 'failed') &&
      !state.retrying &&
      state.attempt === 0 &&
      !state.resume &&
      node.type !== 'logic.merge' &&
      !isLoopType(node.type) &&
      !state.loops.some((f) => loaded.bodies.get(f.loopId)?.has(node.id))
    ) {
      return finish(stored, loaded, events, 'failed', { nodeId: node.id, code: 'parallel.join', message: `Parallel branches met at “${node.name || node.id}” without a Merge; it already ran, so it doesn’t run again` });
    }

    // Pinned outputs in test runs (TST-06).
    const pins = state.test?.pins ?? {};
    if (run.mode === 'test' && Object.prototype.hasOwnProperty.call(pins, node.id) && !isLoopType(node.type)) {
      state.data[node.id] = clone(pins[node.id]);
      run.steps[node.id] = { status: 'succeeded', port: portsOf(manifest, node.settings)[0]?.id, output: pins[node.id], attempts: [], pinned: true };
      events.push(event(run, 'step.succeeded', node.id, { pinned: true, ms: 0 }));
      countStep(state, loaded, limits, node.id);
      return proceed(stored, loaded, events, node, portsOf(manifest, node.settings)[0]?.id ?? 'out');
    }

    // Repeat (FLW-16): the engine checks its conditions before or after each pass.
    if (node.type === 'logic.while') return repeat(stored, loaded, limits, events, node, manifest);

    // A Merge that branches arrive at (FLW-14).
    let joined: string[] | undefined;
    if (node.type === 'logic.merge' && (node.settings?.mode === 'all' || state.branches || state.joins?.[node.id])) {
      const joins = (state.joins ??= {});
      const j = (joins[node.id] ??= { arrived: [] });
      if (node.settings?.mode === 'all') {
        if (!j.ready) {
          j.arrived.push(from ?? '');
          // Wait here while another branch can still arrive.
          if ((state.branches ?? []).some((b) => b.join !== node.id && b.next && reaches(loaded, b.next.nodeId, node.id))) {
            park(state, { join: node.id });
            return settle(stored, loaded, events);
          }
          if (state.branches) state.branches = state.branches.filter((b) => b.join !== node.id);
        }
        joined = j.arrived;
        delete joins[node.id];
      } else if (j.fired) {
        // The Merge continued with the first branch to arrive; this one ends here.
        return endBranch(stored, loaded, events, node.id, 'joined');
      } else j.fired = true;
      if (!Object.keys(joins).length) delete state.joins;
      if (state.branches && !state.branches.length) delete state.branches;
    }

    // A limit on steps that use this connection or provider (RUN-35) holds the step until its window has room.
    const held = run.mode === 'production' ? await stepLimit(run, loaded, node) : null;
    if (held) {
      events.push(event(run, 'flow.throttled', node.id, { scope: held.scope, until: new Date(held.until).toISOString() }));
      if (state.branches) {
        park(state, { notBefore: held.until });
        return settle(stored, loaded, events);
      }
      await commit(stored, events, undefined, true, [{ job: job(run), runAt: held.until }]);
      return;
    }

    const startedAt = clock.now();
    const attempt = state.attempt + 1;
    // A retry or a resume continues the step's record; anything else starts a new one.
    const resuming = !!state.resume;
    const prev = run.steps[node.id];
    const rec: StepRecord = (resuming || state.attempt > 0 || state.retrying) && prev ? prev : { status: 'running', attempts: [] };
    delete state.retrying;
    rec.status = 'running';
    if (!resuming) {
      rec.attempts.push({ startedAt: new Date(startedAt).toISOString() });
      events.push(event(run, 'step.started', node.id, { attempt }));
    }
    run.steps[node.id] = rec;

    const span = options.tracer?.startSpan('kw.step', { 'kw.tenant': run.tenantId, 'kw.run': run.id, 'kw.step': node.id, 'kw.step.type': node.type, 'kw.attempt': attempt }, { parent: working.get(stored)?.span });
    let result: StepResult;
    const controller = new AbortController();
    controllers.set(run.id, controller);
    tenantOf.set(run.id, run.tenantId);
    const work = working.get(stored);
    if (work) work.controller = controller;
    try {
      const ctx = await context(stored, loaded, node, manifest, attempt, controller.signal, events, from, frame);
      if (joined) ctx.joined = joined;
      if (node.type === 'logic.loop') {
        result = loopItems(ctx, node, limits);
      } else if (node.type === 'flow.subworkflow') {
        result = await subworkflow(ctx, stored, rec, limits);
      } else if (run.mode === 'test' && run.testMode !== 'live' && manifest.external) {
        result = { output: options.samples?.[node.type]?.(ctx) ?? sampleFromSchema(manifest.output) };
      } else {
        const handler = handlers[node.type];
        if (!handler) throw new FatalError(`No handler is registered for ${node.type}`, { code: 'step.noHandler' });
        // An HTTP request's own timeout setting, then the step's option, then the defaults (RUN-17).
        const own = node.type === 'http.request' ? Number(ctx.settings.timeout) || limits.httpTimeoutSeconds : limits.stepTimeoutSeconds;
        const timeoutMs = Math.min(Number(node.options?.timeout ?? own), limits.httpMaxTimeoutSeconds) * 1000;
        result = await withTimeout(Promise.resolve(handler(ctx)), timeoutMs, controller);
        // Test runs don't wait: resume at once with the chosen outcome (TST-08).
        if ('wait' in result && run.mode === 'test') {
          // A callback step resumes at once in a test run, with a payload saying so (EMB-20).
          const outcome = state.test?.outcomes?.[node.id];
          const resumed = result.wait.kind === 'callback' ? { by: 'callback' as const, payload: { test: true, ...(outcome ? { outcome } : {}) } } : testResume(node.type, outcome, node.settings);
          result = await handler({ ...ctx, resumed });
        }
      }
    } catch (err) {
      span?.recordError?.(err);
      span?.end();
      controllers.delete(run.id);
      tenantOf.delete(run.id);
      state.resume = undefined;
      // The lease was lost (G-03): the worker that holds the job now runs the step.
      if (work?.lost) return;
      return failure(stored, loaded, limits, events, node, rec, err, startedAt);
    }
    span?.end();
    controllers.delete(run.id);
    tenantOf.delete(run.id);
    state.resume = undefined;
    if (work?.lost) return;
    const ms = clock.now() - startedAt;
    run.activeMs += ms;
    options.metrics?.histogram('kw.step.duration', ms, { type: node.type });
    const last = rec.attempts[rec.attempts.length - 1];
    if (last) last.endedAt = nowIso();

    if ('wait' in result) return suspend(stored, loaded, events, node, rec, result.wait, limits);
    // An output that can't be stored fails the step like any error, once (G-01): it must never fail the job instead.
    if (!('loop' in result) && !('end' in result)) {
      const before = { data: state.data[node.id], output: rec.output, outputRef: rec.outputRef, runOutput: run.output, vars: { ...state.vars } };
      try {
        if ('filtered' in result) checkOutput(result.output, limits);
        else {
          await store(stored, node, rec, result.output, limits, result.vars);
          if (result.vars) Object.assign(state.vars, result.vars);
          // The run as a whole must stay within its limit too (G-13): the output that takes it over isn't kept.
          if (stateBytes(stored) > limits.stateBytes) throw new LimitError(`The run’s saved data would be over ${limits.stateBytes} bytes (limits.stateBytes); store large data outside the run, or keep fewer results`, 'limit.state');
        }
      } catch (err) {
        state.data[node.id] = before.data;
        if (before.data === undefined) delete state.data[node.id];
        rec.output = before.output;
        rec.outputRef = before.outputRef;
        run.output = before.runOutput;
        state.vars = before.vars;
        run.activeMs -= ms;
        return failure(stored, loaded, limits, events, node, rec, err, startedAt);
      }
    }
    countStep(state, loaded, limits, node.id);
    state.attempt = 0;
    if ('loop' in result) return enterLoop(stored, loaded, events, node, rec, result.loop.items);
    if ('end' in result) {
      rec.status = 'succeeded';
      rec.output = { status: result.end.status, message: result.end.message };
      events.push(event(run, 'step.succeeded', node.id, { ms }));
      return finish(stored, loaded, events, result.end.status, result.end.status === 'failed' ? { nodeId: node.id, code: 'run.ended', message: result.end.message ?? 'Ended as failed' } : undefined);
    }
    if ('filtered' in result) {
      rec.status = 'succeeded';
      rec.output = result.output;
      state.data[node.id] = result.output;
      events.push(event(run, 'step.succeeded', node.id, { ms, filtered: true }));
      // Inside a For each, a Filter ends that item's iteration rather than the run.
      if (frame && loaded.bodies.get(frame.loopId)?.has(node.id)) return endIteration(stored, loaded, events, 'succeeded', result.output);
      // In a parallel branch, it ends that branch (FLW-14).
      if (state.branches) return endBranch(stored, loaded, events, node.id, 'filtered');
      return finish(stored, loaded, events, 'filtered');
    }
    const port = result.port ?? portsOf(manifest, node.settings)[0]?.id ?? 'out';
    rec.status = 'succeeded';
    rec.port = port;
    if (result.warning) rec.warning = result.warning;
    events.push(event(run, 'step.succeeded', node.id, { port, ms }));
    return proceed(stored, loaded, events, node, port);
  }

  /** Builds the context a handler runs with. */
  async function context(stored: StoredRun, loaded: Loaded, node: WorkflowNode, manifest: StepManifest, attempt: number, signal: AbortSignal, events: RunEvent[], from?: string, frame?: RunState['loops'][number]): Promise<StepContext> {
    const { run, state } = stored;
    const steps: Record<string, unknown> = {};
    // Only the large outputs this step's settings read are loaded (G-13); others stay { $ref }.
    const wanted = stepsRead(node);
    for (const [id, v] of Object.entries(state.data)) steps[id] = isRef(v) && (!wanted || wanted.has(id)) ? JSON.parse((await storage.getBlob(run.tenantId, v.$ref)) ?? 'null') : v;
    const secrets: Record<string, string> = {};
    for (const name of secretNames(node.settings)) {
      const value = await options.credentials?.secret(run.tenantId, name);
      if (value !== undefined) {
        secrets[name] = value;
        remember(state, value);
        await credentialUsed(run, node.id, { kind: 'secret', name });
      }
    }
    for (const value of envSecretValues) remember(state, value);
    const inLoop = frame && loaded.bodies.get(frame.loopId)?.has(node.id);
    const scope = buildScope({
      steps,
      vars: state.vars,
      run: { id: run.id, startedAt: run.startedAt, version: run.version, mode: run.mode },
      env: options.env ?? {},
      secrets,
      ...(inLoop ? { item: frame!.items[frame!.index], index: frame!.index } : node.type === 'logic.while' ? { index: frame?.loopId === node.id ? frame.index + 1 : 0 } : {}),
    });
    // One time budget for all the step's templates, its handler's renders included (G-14).
    const until = renderDeadline(limitsFor(run.tenantId).renderMs);
    let rendered: Record<string, unknown>;
    try {
      rendered = renderSettings(manifest, node.settings ?? {}, scope, { until });
    } catch (err) {
      const field = (err as { field?: unknown }).field;
      throw new FatalError(`A setting couldn’t be worked out: ${(err as Error).message}`, { code: 'step.template', ...(typeof field === 'string' ? { field } : {}) });
    }
    const loopFrame = isLoopType(node.type) ? state.loops.find((f) => f.loopId === node.id) : undefined;
    const timezone = loaded.def.settings?.timezone ?? 'UTC';
    // A calendar the host keeps is looked up only when a step counts working time (FLW-13).
    const named = loaded.def.settings?.calendar;
    const calendar = typeof named === 'string' && Object.values(node.settings ?? {}).some(isWorkingUnit) ? await options.calendars?.(run.tenantId, named) : undefined;
    return {
      tenantId: run.tenantId,
      runId: run.id,
      workflowId: run.workflowId,
      node,
      manifest,
      settings: rendered,
      raw: node.settings ?? {},
      attempt,
      idempotencyKey: `${run.id}:${node.id}${inLoop ? `:${frame!.index}` : ''}`,
      limits: limitsFor(run.tenantId),
      signal,
      mode: run.mode,
      dry: run.mode === 'test' && run.testMode !== 'live',
      ...(state.resume ? { resumed: state.resume } : {}),
      ...(run.mode === 'test' && state.test?.outcomes?.[node.id] ? { outcome: state.test.outcomes[node.id] } : {}),
      render: (t, encode) => withBudget(until, (budget) => renderTemplate(t, { scope, ...budget, ...(encode ? { stringify: encode } : {}) })),
      value: (t) => withBudget(until, (budget) => templateValue(t, { scope, ...budget })),
      secret: async (name) => {
        const v = await options.credentials?.secret(run.tenantId, name);
        if (v !== undefined) {
          remember(state, v);
          await credentialUsed(run, node.id, { kind: 'secret', name });
        }
        return v;
      },
      connection: (id) => connection(run, node.id, id, state),
      needsReauth: async (id, reason) => {
        await options.credentials?.needsReauth?.(run.tenantId, id, reason);
        // Saved with the step's result, so the inspector can flag the step (TEN-04).
        events.push(event(run, 'connection.needsReauth', node.id, { connectionId: id }));
      },
      log: redactingLogger(state, { tenantId: run.tenantId, runId: run.id, workflowId: run.workflowId, stepId: node.id }),
      env: options.env ?? {},
      timezone,
      addTime: (amount, unit) => {
        if (isWorkingUnit(unit) && typeof named === 'string' && !calendar) throw new FatalError(`There is no calendar named “${named}”`, { code: 'calendar.missing' });
        return addTime(new Date(clock.now()), amount, unit, typeof named === 'string' ? (calendar ?? undefined) : named, timezone);
      },
      ...(from ? { from } : {}),
      now: () => new Date(clock.now()),
      suspend: ({ timeoutSeconds }) => {
        const deadline = new Date(clock.now() + Math.max(1, timeoutSeconds) * 1000);
        const token = newToken(deadline);
        const wait: WaitRequest = { kind: 'callback', tokenHash: sha256(token), deadline };
        return { token, wait: { wait } };
      },
      ...(loopFrame ? { loopResult: { count: loopFrame.items.length, results: loopFrame.results, failed: loopFrame.failed } } : {}),
    };
  }

  /** The steps a step's settings read, by their first path segment; null when a template can't be read, and every one loads. */
  function stepsRead(node: WorkflowNode): Set<string> | null {
    const out = new Set<string>();
    let ok = true;
    const visit = (v: unknown) => {
      if (typeof v === 'string') {
        if (!v.includes('{{')) return;
        try {
          for (const p of templatePaths(v)) out.add(p.split(/[.[]/)[0]);
        } catch {
          ok = false;
        }
      } else if (Array.isArray(v)) v.forEach(visit);
      else if (v && typeof v === 'object') Object.values(v).forEach(visit);
    };
    visit(node.settings);
    return ok ? out : null;
  }

  function remember(state: RunState, secret: string) {
    state.secretsUsed = [...new Set([...(state.secretsUsed ?? []), secret])];
  }

  /** A step's logger: its run's secrets redacted, and the tenant, run and step on every line. */
  function redactingLogger(state: RunState, ids: Record<string, string>): Logger {
    const wrap = (level: keyof Logger) => (message: string, fields?: Record<string, unknown>) =>
      log[level](redact(message, state.secretsUsed ?? []), { ...ids, ...redact(fields, state.secretsUsed ?? []) });
    return { debug: wrap('debug'), info: wrap('info'), warn: wrap('warn'), error: wrap('error') };
  }

  /** A connection for this tenant, refreshed once at a time when its token has expired. */
  async function connection(run: RunRecord, nodeId: string, id: string, state: RunState): Promise<Connection> {
    const { tenantId } = run;
    const creds = options.credentials;
    let conn = await creds?.connection(tenantId, id);
    if (!conn) throw new FatalError(`Connection ${id} doesn’t exist`, { code: 'connection.missing' });
    if (expiring(conn) && creds?.refresh) {
      const key = `${tenantId}\u0000${id}`;
      let pending = refreshes.get(key);
      if (!pending) {
        pending = refreshOnce(tenantId, id).finally(() => refreshes.delete(key));
        refreshes.set(key, pending);
      }
      conn = await pending;
    }
    for (const secret of authSecrets(conn)) remember(state, secret);
    await credentialUsed(run, nodeId, { kind: 'connection', connectionId: id });
    return conn;
  }

  const expiring = (c: Connection) => c.auth.kind === 'oauth2' && !!c.auth.expiresAt && Date.parse(c.auth.expiresAt) <= clock.now() + 30_000;

  /**
   * Refreshes a token once across every process: the one that
   * claims the refresh does it, and releases the claim when it's done; the
   * others wait for its new token, take the claim themselves once it's free,
   * and refresh anyway only if neither happens within 10 seconds.
   */
  async function refreshOnce(tenantId: string, id: string): Promise<Connection> {
    const creds = options.credentials!;
    const key = `${tenantId}\u0001refresh\u0001${id}`;
    const claimed = async () => {
      try {
        return await creds.refresh!(tenantId, id);
      } finally {
        await storage.releaseClaim?.(key);
      }
    };
    if (await storage.claimOnce(key, 30_000)) return claimed();
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 200));
      const c = await creds.connection(tenantId, id);
      if (c && !expiring(c)) return c;
      if (await storage.claimOnce(key, 30_000)) return claimed();
    }
    return creds.refresh!(tenantId, id);
  }

  /** A step read a secret or a connection: audited by name, never by value. */
  async function credentialUsed(run: RunRecord, stepId: string, what: { kind: 'secret'; name: string } | { kind: 'connection'; connectionId: string }): Promise<void> {
    if (options.audit) await audit(run.tenantId, { type: 'system', id: 'runtime' }, 'credential.used', runTarget(run), { stepId, ...what });
  }

  /** Stores an output: inline, or by reference past the inline cap. */
  async function store(stored: StoredRun, node: WorkflowNode, rec: StepRecord, output: unknown, limits: Limits, vars?: Record<string, unknown>): Promise<void> {
    const { run, state } = stored;
    const bytes = checkOutput(output, limits);
    if (vars) checkOutput(vars, limits);
    const safe = redact(output, state.secretsUsed ?? []);
    if (bytes > limits.inlineOutputBytes) {
      const ref = await storage.putBlob(run.tenantId, run.id, JSON.stringify(safe));
      state.data[node.id] = { $ref: ref };
      rec.outputRef = ref;
      delete rec.output;
    } else {
      state.data[node.id] = safe;
      rec.output = safe;
    }
    run.output = rec.outputRef ? { $ref: rec.outputRef } : safe;
  }

  /** An output's size as JSON, or the error that fails its step: too big, or not JSON at all (a cycle, a BigInt). */
  function checkOutput(output: unknown, limits: Limits): number {
    let bytes: number;
    try {
      bytes = jsonBytes(output);
    } catch (err) {
      throw new FatalError(`The step’s output can’t be stored as JSON: ${(err as Error).message}`, { code: 'step.output' });
    }
    if (bytes > limits.outputBytes) throw new LimitError(`The step’s output is over ${limits.outputBytes} bytes (limits.outputBytes)`, 'limit.output');
    return bytes;
  }

  /** A step failed: retry it, continue past it, or fail the run. */
  async function failure(stored: StoredRun, loaded: Loaded, limits: Limits, events: RunEvent[], node: WorkflowNode, rec: StepRecord, err: unknown, startedAt: number): Promise<void> {
    const { run, state } = stored;
    const c = classify(err);
    const message = redact(c.message, state.secretsUsed ?? []);
    const field = c.field ? { field: c.field } : {};
    const last = rec.attempts[rec.attempts.length - 1];
    if (last) {
      last.endedAt = nowIso();
      last.error = { code: c.code, message, retryable: c.retryable, ...field };
    }
    run.activeMs += clock.now() - startedAt;
    const retries = node.options?.retries ?? loaded.def.settings?.retries ?? limits.retries;
    const attempt = state.attempt + 1;
    if (c.retryable && attempt <= retries) {
      const base = node.options?.backoff === 'fixed' ? 5000 : 1000 * 2 ** (attempt - 1);
      const jitter = node.options?.backoff === 'fixed' ? 0 : Math.round(base * 0.25 * Math.random());
      const waitMs = Math.max(Math.min(base + jitter, 300_000), c.retryAfterMs ?? 0);
      state.attempt = attempt;
      rec.status = 'running';
      events.push(event(run, 'step.failed', node.id, { attempt, error: { code: c.code, message, ...field }, retryable: true, willRetry: true, retryInMs: waitMs }));
      options.metrics?.counter('kw.step.retries', 1, { type: node.type });
      // Test runs record the backoff but don't sit through it.
      const at = run.mode === 'test' ? clock.now() : clock.now() + waitMs;
      // Other parallel branches go on during the backoff (FLW-14).
      if (state.branches && at > clock.now()) {
        park(state, { notBefore: at });
        return settle(stored, loaded, events);
      }
      await commit(stored, events, undefined, true, [{ job: job(run), runAt: at }]);
      return;
    }
    state.attempt = 0;
    countStep(state, loaded, limits, node.id);
    events.push(event(run, 'step.failed', node.id, { attempt, error: { code: c.code, message, ...field }, retryable: c.retryable, willRetry: false }));
    const frame = state.loops[state.loops.length - 1];
    const inLoop = frame && loaded.bodies.get(frame.loopId)?.has(node.id);
    // An error output takes the run down its own branch (RUN-30), before onError: continue.
    if ((loaded.index.out.get(node.id) ?? []).some((e) => portOf(e) === 'error')) {
      const output = { error: { code: c.code, message } };
      rec.status = 'failed';
      rec.port = 'error';
      state.data[node.id] = output;
      rec.output = output;
      return proceed(stored, loaded, events, node, 'error');
    }
    if (node.options?.onError === 'continue') {
      const output = { error: { code: c.code, message } };
      rec.status = 'failed';
      rec.warning = message;
      state.data[node.id] = output;
      rec.output = output;
      return proceed(stored, loaded, events, node, portsOf(registry.get(node.type)!, node.settings)[0]?.id ?? 'out');
    }
    rec.status = 'failed';
    if (inLoop) {
      const loopNode = loaded.index.byId.get(frame.loopId)!;
      if (loopNode.settings?.onItemError === 'continue') return endIteration(stored, loaded, events, 'failed', { error: { code: c.code, message } });
    }
    return finish(stored, loaded, events, 'failed', { nodeId: node.id, ...field, code: c.code, message });
  }

  /** Suspend on a wait. */
  async function suspend(stored: StoredRun, loaded: Loaded, events: RunEvent[], node: WorkflowNode, rec: StepRecord, w: import('./types').WaitRequest, limits: Limits): Promise<void> {
    const { run, state } = stored;
    const until = w.kind === 'delay' ? w.until : w.deadline;
    if (until.getTime() - clock.now() > limits.waitSeconds * 1000) {
      return failure(stored, loaded, limits, events, node, rec, new LimitError(`The wait is longer than ${limits.waitSeconds / 86_400} days (limits.waitSeconds)`, 'limit.wait'), clock.now());
    }
    const frame = state.loops[state.loops.length - 1];
    const wait: WaitRecord = {
      id: newId('wait'),
      nodeId: node.id,
      kind: w.kind,
      since: nowIso(),
      ...(w.kind === 'delay' ? { resumeAt: w.until.toISOString() } : { deadline: w.deadline.toISOString(), ...('timeoutPort' in w ? { timeoutPort: w.timeoutPort } : {}) }),
      ...(w.kind === 'callback' ? { tokenHashes: [w.tokenHash] } : {}),
      ...(w.kind === 'workflow' ? { child: w.runId } : {}),
      ...(w.kind === 'event' ? { event: w.event } : {}),
      ...(w.kind === 'approval' ? { approver: w.approver, message: w.message, ...(w.form ? { form: w.form } : {}) } : {}),
      ...(frame && loaded.bodies.get(frame.loopId)?.has(node.id) ? { iteration: frame.index } : {}),
    };
    const deliveries: ApprovalDelivery[] = [];
    const waitEvents = [event(run, 'step.waiting', node.id, { kind: w.kind }), event(run, 'run.waiting', node.id, { kind: w.kind, resumeAt: wait.resumeAt, deadline: wait.deadline })];
    const jobs: OutboxJob[] = [{ job: { ...job(run), kind: w.kind === 'delay' ? 'wake' : 'deadline', waitId: wait.id }, runAt: until.getTime() }];
    if (w.kind === 'approval') {
      // One single-use token per approver (FLW-12): a link says who decided.
      const who = w.approvers?.length ? w.approvers : [w.approver];
      const tokens = Object.fromEntries(who.map((a) => [a, newToken(until)]));
      wait.tokenHashes = who.map((a) => sha256(tokens[a]));
      // Every token names its approver (G-17): a decision made with it is theirs, whatever the caller says.
      wait.tokenApprovers = Object.fromEntries(who.map((a) => [sha256(tokens[a]), a]));
      if (!w.links) wait.links = false;
      if (w.approvers) Object.assign(wait, { approvers: w.approvers, rule: w.rule });
      if (w.remindEveryMs) {
        wait.remindEveryMs = w.remindEveryMs;
        if (clock.now() + w.remindEveryMs < until.getTime()) jobs.push({ job: { ...job(run), kind: 'remind', waitId: wait.id }, runAt: clock.now() + w.remindEveryMs });
      }
      if (w.escalate && w.escalate.at.getTime() < until.getTime()) {
        Object.assign(wait, { escalateAt: w.escalate.at.toISOString(), escalateTo: w.escalate.to });
        jobs.push({ job: { ...job(run), kind: 'escalate', waitId: wait.id }, runAt: w.escalate.at.getTime() });
      }
      const requested = event(run, 'approval.requested', node.id, {
        waitId: wait.id,
        approver: w.approver,
        message: w.message,
        deadline: wait.deadline,
        ...(w.form ? { form: w.form } : {}),
        ...(w.approvers ? { approvers: w.approvers, rule: w.rule } : {}),
      });
      // The tokens and links go to the deliverApproval hook only; no event holds them.
      deliveries.push(delivery('requested', run, wait, tokens));
      waitEvents.push(requested);
    }
    rec.status = 'waiting';
    // In a parallel run, this branch steps aside and the others go on (FLW-14).
    if (state.branches) {
      if (!storage.multipleWaits) {
        return failure(stored, loaded, limits, events, node, rec, new FatalError('This storage adapter can’t hold waits in parallel branches (see StorageAdapter.multipleWaits)', { code: 'parallel.waits' }), clock.now());
      }
      (run.waits ??= []).push(wait);
      events.push(waitEvents[0], ...waitEvents.slice(2));
      park(state, { waitId: wait.id });
      await settle(stored, loaded, events, deliveries, jobs);
    } else {
      run.status = 'waiting';
      run.waiting = wait;
      events.push(...waitEvents);
      await commit(stored, events, deliveries, true, jobs);
    }
    // The run it started may have finished before this wait was saved (FLW-15).
    if (w.kind === 'workflow') {
      const child = await storage.getRun(run.tenantId, w.runId);
      if (child && FINAL_STATUSES.includes(child.run.status)) await resumeParent(child.run);
    }
  }

  /** Approve and reject links for a token, when the host builds them. */
  function linksFor(run: RunRecord, token: string): { links?: { approve: string; reject: string } } {
    if (!options.approvalLink) return {};
    const link = (decision: 'approved' | 'rejected') => options.approvalLink!({ token, decision, tenantId: run.tenantId, runId: run.id });
    return { links: { approve: link('approved'), reject: link('rejected') } };
  }

  /** What the deliverApproval hook gets for these tokens: each approver's token, and links when on. */
  function delivery(kind: ApprovalDelivery['kind'], run: RunRecord, w: WaitRecord, tokens: Record<string, string>): ApprovalDelivery {
    return {
      kind,
      tenantId: run.tenantId,
      runId: run.id,
      workflowId: run.workflowId,
      nodeId: w.nodeId,
      waitId: w.id,
      ...(w.message ? { message: w.message } : {}),
      ...(w.deadline ? { deadline: w.deadline } : {}),
      ...(w.form ? { form: w.form } : {}),
      to: Object.entries(tokens).map(([approver, token]) => ({ approver, token, ...(w.links !== false ? linksFor(run, token) : {}) })),
    };
  }

  /**
   * An open approval's reminder or escalation came due: the
   * approvers who haven't decided get new tokens in `approval.reminded`, or
   * the escalation target gets one in `approval.escalated` and can then
   * decide alone. The tokens reach the deliverApproval hook only.
   */
  async function nudge(stored: StoredRun, j: LeasedJob, work?: Work): Promise<void> {
    for (let i = 0; i < 5; i++) {
      const s = i === 0 ? stored : await mustGet(j.tenantId, j.runId);
      if (work) working.set(s, work);
      const w = pendingWaits(s.run).find((x) => x.id === j.waitId);
      if (!w || w.kind !== 'approval' || FINAL_STATUSES.includes(s.run.status)) return;
      if (j.kind === 'escalate' && (!w.escalateTo || w.escalatedTo)) return;
      const to = j.kind === 'escalate' ? [w.escalateTo!] : pendingApprovers(w);
      const tokens = Object.fromEntries(to.map((a) => [a, newToken(w.deadline)]));
      for (const [a, t] of Object.entries(tokens)) {
        w.tokenHashes = [...(w.tokenHashes ?? []), sha256(t)];
        (w.tokenApprovers ??= {})[sha256(t)] = a;
      }
      if (j.kind === 'escalate') w.escalatedTo = w.escalateTo;
      const e = event(s.run, j.kind === 'remind' ? 'approval.reminded' : 'approval.escalated', w.nodeId, j.kind === 'remind' ? { waitId: w.id, pending: to } : { waitId: w.id, to: w.escalateTo });
      const next = clock.now() + (w.remindEveryMs ?? 0);
      const again = j.kind === 'remind' && w.remindEveryMs && w.deadline && next < Date.parse(w.deadline) ? [{ job: { ...job(s.run), kind: 'remind' as const, waitId: w.id }, runAt: next }] : [];
      if (await commit(s, [e], [delivery(j.kind === 'remind' ? 'reminded' : 'escalated', s.run, w, tokens)], false, again)) return;
    }
  }

  /**
   * One approver's decision. Under the `any` rule, or from the
   * approver it escalated to, it decides; otherwise it is a vote, and the
   * request is decided once the votes settle it. Returns the events, and the
   * outcome when it is decided.
   */
  function decideOn(s: StoredRun, w: WaitRecord, by: string | undefined, decision: 'approved' | 'rejected', comment: string | null, values: Record<string, unknown> | undefined) {
    if (decidesAlone(w, by)) {
      const payload = { decision, by: by ?? null, comment, ...(values ? { values } : {}), ...(w.votes ? { votes: w.votes } : {}) };
      return { events: [event(s.run, 'approval.decided', w.nodeId, { waitId: w.id, decision, by: by ?? null, comment })], resume: payload };
    }
    if (!by || !approversOf(w).includes(by)) throw new RunStateError(`${by ? `“${by}”` : 'Someone unnamed'} isn’t one of this request’s approvers`);
    if (w.votes?.some((v) => v.by === by)) throw new TokenError('token.used', 'This approver has already decided');
    const r = addVote(w, { by, decision, at: nowIso(), comment, ...(values ? { values } : {}) });
    const events = [event(s.run, 'approval.voted', w.nodeId, { waitId: w.id, by, decision, approvals: r.approvals, rejections: r.rejections, needed: r.needed })];
    if (!r.decision) return { events, resume: null };
    events.push(event(s.run, 'approval.decided', w.nodeId, { waitId: w.id, decision: r.decision, by, comment, rule: w.rule?.kind }));
    return { events, resume: { decision: r.decision, by, comment, ...(values ? { values } : {}), votes: w.votes } };
  }

  /**
   * Run workflow: starts the other workflow — the version chosen,
   * pinned for the run it starts — and waits for it; called again, turns how
   * that run ended into this step's output or failure. A test run runs the
   * other workflow as a test, to the end, at once.
   */
  async function subworkflow(ctx: StepContext, stored: StoredRun, rec: StepRecord, limits: Limits): Promise<StepResult> {
    const { run } = stored;
    const r = ctx.resumed;
    if (r?.by === 'workflow') return childResult(r.payload as ChildEnd);
    if (r?.by === 'deadline') {
      if (rec.childRunId) await cancel(run.tenantId, rec.childRunId, { type: 'system', id: 'subworkflow-timeout' }).catch(() => undefined);
      throw new FatalError('The workflow it ran didn’t finish in time', { code: 'subworkflow.timeout' });
    }
    const depth = (run.parent?.depth ?? 0) + 1;
    if (depth > limits.subworkflowDepth) throw new LimitError(`Workflows can run workflows at most ${limits.subworkflowDepth} deep (limits.subworkflowDepth)`, 'limit.depth');
    const workflowId = String(ctx.raw.workflow ?? '');
    const asked = String(ctx.raw.version ?? 'active').trim() || 'active';
    const version = asked === 'active' ? 'active' : Number(asked);
    if (version !== 'active' && !(Number.isInteger(version) && version > 0)) throw new FatalError(`“${asked}” isn’t a version: use active or a number`, { code: 'step.settings' });
    const def = await findWorkflow(run.tenantId, workflowId, version);
    if (!def) throw new FatalError(version === 'active' ? `Workflow ${workflowId} isn’t active` : `Version ${version} of workflow ${workflowId} isn’t available`, { code: 'subworkflow.missing' });
    const input = mapLines(ctx.raw.input, ctx.value);
    const parent = { runId: run.id, nodeId: ctx.node.id, depth };
    if (run.mode === 'test') {
      const child = await test(def, input, { tenantId: run.tenantId, testMode: run.testMode, parent, ...(run.subjects ? { subjects: run.subjects } : {}) });
      rec.childRunId = child.id;
      if (ctx.raw.wait === false) return { output: { runId: child.id, status: 'started', version: child.version, output: null } };
      return childResult(await childEnd(child));
    }
    const { run: child } = await startDetailed(def, input, { tenantId: run.tenantId, idempotencyKey: `subworkflow:${ctx.idempotencyKey}:${run.startedAt ?? ''}`, parent, ...(run.subjects ? { subjects: run.subjects } : {}) });
    rec.childRunId = child.id;
    if (ctx.raw.wait === false) return { output: { runId: child.id, status: 'started', version: child.version, output: null } };
    if (FINAL_STATUSES.includes(child.status)) return childResult(await childEnd(child));
    const hours = Number(ctx.settings.timeout) > 0 ? Number(ctx.settings.timeout) : 24;
    return { wait: { kind: 'workflow', runId: child.id, deadline: new Date(clock.now() + hours * 3_600_000) } };
  }

  type ChildEnd = { runId: string; status: RunStatus; version: number | null; output: unknown; error?: RunRecord['error'] };

  /** How a run a Run workflow step started ended, its output read back if stored apart. */
  async function childEnd(child: RunRecord): Promise<ChildEnd> {
    const output = isRef(child.output) ? JSON.parse((await storage.getBlob(child.tenantId, child.output.$ref)) ?? 'null') : (child.output ?? null);
    return { runId: child.id, status: child.status, version: child.version, output, ...(child.error ? { error: child.error } : {}) };
  }

  function childResult(end: ChildEnd): StepResult {
    if (end.status === 'succeeded' || end.status === 'filtered') return { output: { runId: end.runId, status: end.status, version: end.version, output: end.output } };
    // Its failure follows this step's own error settings: retries don't start it again, the error output and Continue do apply.
    throw new FatalError(`The workflow it ran ${end.status === 'timed_out' ? 'timed out' : end.status}${end.error?.message ? `: ${end.error.message}` : ''}`, { code: 'subworkflow.failed' });
  }

  /** The definition to run: the host's `loadWorkflow`, or the active version. */
  async function findWorkflow(tenantId: string, workflowId: string, version: number | 'active'): Promise<WorkflowDefinition | null> {
    if (!workflowId) return null;
    if (options.loadWorkflow) return (await options.loadWorkflow(tenantId, workflowId, version)) ?? null;
    const a = await storage.getActivation(tenantId, workflowId);
    if (!a || (version !== 'active' && a.version !== version)) return null;
    return storage.getDefinition(tenantId, a.definitionHash);
  }

  /** A run a Run workflow step started has ended: continue that step's run. Throws when it can't, so the job doing it tries again. */
  async function resumeParent(child: RunRecord): Promise<void> {
    if (!child.parent) return;
    const end = await childEnd(child);
    const parentId = child.parent.runId;
    if (!(await storage.getRun(child.tenantId, parentId))) return;
    await act(child.tenantId, parentId, (s, jobs) => {
      const w = pendingWaits(s.run).find((x) => x.kind === 'workflow' && x.child === child.id);
      if (!w) return null;
      if (release(s, w, { by: 'workflow', payload: end })) jobs.push({ job: job(s.run) });
      return [event(s.run, 'run.resumed', w.nodeId, { by: 'workflow', runId: child.id })];
    });
  }

  /** For each: take the items and start the first iteration. */
  function loopItems(ctx: StepContext, node: WorkflowNode, limits: Limits): StepResult {
    let items = ctx.value(String(node.settings?.items ?? ''));
    if (items == null || items === '') items = [];
    if (!Array.isArray(items)) throw new FatalError('Items isn’t a list', { code: 'step.settings' });
    const cap = Math.min(Number(node.settings?.cap ?? limits.loopItems) || limits.loopItems, limits.loopItems);
    if (items.length > cap) throw new LimitError(`The list has ${items.length} items; this For each takes at most ${cap} (its cap, up to limits.loopItems)`, 'limit.loopItems');
    return { loop: { items } };
  }

  /**
   * Repeat: on arrival, and again after each pass, check the
   * conditions — before each pass for `while`, after each for `until` — and
   * run another pass, or leave through Done. Never more than its cap.
   */
  async function repeat(stored: StoredRun, loaded: Loaded, limits: Limits, events: RunEvent[], node: WorkflowNode, manifest: StepManifest): Promise<void> {
    const { run, state } = stored;
    const top = state.loops[state.loops.length - 1];
    const again = top?.loopId === node.id;
    let rec = run.steps[node.id];
    const startedAt = clock.now();
    if (!again) {
      rec = { status: 'running', attempts: [{ startedAt: new Date(startedAt).toISOString() }] };
      run.steps[node.id] = rec;
      events.push(event(run, 'step.started', node.id, { attempt: 1 }));
      countStep(state, loaded, limits, node.id);
    }
    let match: boolean;
    try {
      const ctx = await context(stored, loaded, node, manifest, 1, new AbortController().signal, events, state.next?.from, top);
      match = evaluateConditions((node.settings?.conditions as Condition[]) ?? [], node.settings?.logic === 'any' ? 'any' : 'all', ctx.value);
    } catch (err) {
      if (again) state.loops.pop();
      return failure(stored, loaded, limits, events, node, rec, err, startedAt);
    }
    const passes = again ? top.index + 1 : 0;
    const more = node.settings?.mode === 'until' ? !again || !match : match;
    const frame = again ? top : { loopId: node.id, items: [], index: 0, entry: (loaded.index.out.get(node.id) ?? []).find((e) => e.port === 'each')?.to ?? '', results: [], failed: 0 };
    if (!more || !frame.entry) {
      if (again) state.loops.pop();
      return leaveLoop(stored, loaded, events, node, frame, rec, { count: passes, capped: false });
    }
    const cap = Math.min(Number(node.settings?.cap) || 100, limits.loopItems);
    if (passes >= cap) {
      if (again) state.loops.pop();
      if (node.settings?.atCap === 'done') return leaveLoop(stored, loaded, events, node, frame, rec, { count: passes, capped: true });
      return failure(stored, loaded, limits, events, node, rec, new LimitError(`Repeat ran ${cap} passes and its conditions still asked for more (its cap, up to limits.loopItems)`, 'limit.loopPasses'), startedAt);
    }
    if (again) {
      frame.index++;
      // Each pass starts clean: the body's steps run again.
      for (const id of loaded.bodies.get(node.id) ?? []) delete state.data[id], delete state.joins?.[id];
    } else state.loops.push(frame);
    state.next = { nodeId: frame.entry, from: node.id };
    return save(stored, events);
  }

  /**
   * Counts a step against `stepsPerRun` — or, for a loop's later passes when
   * the host turned `countLoopIterations` off, against `loopStepsPerRun`.
   */
  function countStep(state: RunState, loaded: Loaded, limits: Limits, nodeId: string): void {
    const frame = state.loops[state.loops.length - 1];
    if (!limits.countLoopIterations && frame && frame.index > 0 && loaded.bodies.get(frame.loopId)?.has(nodeId)) state.loopExecuted = (state.loopExecuted ?? 0) + 1;
    else state.executed++;
  }

  async function enterLoop(stored: StoredRun, loaded: Loaded, events: RunEvent[], node: WorkflowNode, rec: StepRecord, items: unknown[]): Promise<void> {
    const { state } = stored;
    const each = (loaded.index.out.get(node.id) ?? []).find((e) => e.port === 'each');
    if (!items.length || !each) return leaveLoop(stored, loaded, events, node, { loopId: node.id, items, index: 0, entry: each?.to ?? '', results: [], failed: 0 }, rec);
    state.loops.push({ loopId: node.id, items, index: 0, entry: each.to, results: [], failed: 0 });
    rec.status = 'running';
    state.next = { nodeId: each.to, from: node.id };
    await save(stored, events);
  }

  async function leaveLoop(stored: StoredRun, loaded: Loaded, events: RunEvent[], node: WorkflowNode, frame: RunState['loops'][number], rec?: StepRecord, passes?: { count: number; capped: boolean }): Promise<void> {
    const { run, state } = stored;
    const output = { count: passes?.count ?? frame.items.length, ...(passes ? { capped: passes.capped } : {}), results: frame.results, failed: frame.failed };
    const r = rec ?? run.steps[node.id];
    r.status = 'succeeded';
    r.port = 'done';
    // The results are kept once, in the output — by reference past the inline cap — and the record lists each item's status (G-13).
    r.iterations = frame.results.map(({ index, status }) => ({ index, status }));
    const runOutput = run.output;
    try {
      await store(stored, node, r, output, limitsFor(run.tenantId));
      // A loop's results aren't the run's output.
      run.output = runOutput;
      if (stateBytes(stored) > limitsFor(run.tenantId).stateBytes) throw new LimitError(`The run’s saved data would be over ${limitsFor(run.tenantId).stateBytes} bytes (limits.stateBytes)`, 'limit.state');
    } catch (err) {
      delete state.data[node.id];
      delete r.output;
      delete r.outputRef;
      r.status = 'failed';
      const c = classify(err);
      events.push(event(run, 'step.failed', node.id, { attempt: 1, error: { code: c.code, message: c.message }, retryable: false, willRetry: false }));
      return finish(stored, loaded, events, 'failed', { nodeId: node.id, code: c.code, message: c.message });
    }
    events.push(event(run, 'step.succeeded', node.id, { port: 'done', count: output.count, failed: output.failed }));
    return proceed(stored, loaded, events, node, 'done');
  }

  /** An item's iteration ended: on to the next item, or out through Done. */
  async function endIteration(stored: StoredRun, loaded: Loaded, events: RunEvent[], status: 'succeeded' | 'failed', output: unknown): Promise<void> {
    const { run, state } = stored;
    const frame = state.loops[state.loops.length - 1];
    frame.results.push({ index: frame.index, status, ...(output !== undefined ? { output } : {}) });
    if (status === 'failed') frame.failed++;
    // Each item's result is kept until the loop ends: the run's limit stops a loop that would outgrow it (G-13).
    const max = limitsFor(run.tenantId).stateBytes;
    if (stateBytes(stored) > max) {
      frame.results.pop();
      const message = `The run’s saved data would be over ${max} bytes after item ${frame.index + 1} (limits.stateBytes)`;
      events.push(event(run, 'step.failed', frame.loopId, { attempt: 1, error: { code: 'limit.state', message }, retryable: false, willRetry: false }));
      state.loops.pop();
      if (run.steps[frame.loopId]) run.steps[frame.loopId].status = 'failed';
      return finish(stored, loaded, events, 'failed', { nodeId: frame.loopId, code: 'limit.state', message });
    }
    events.push(event(run, 'loop.item', frame.loopId, { index: frame.index, status }));
    // A Repeat checks its conditions again before the next pass (FLW-16).
    if (loaded.index.byId.get(frame.loopId)?.type === 'logic.while') {
      state.next = { nodeId: frame.loopId, from: frame.loopId };
      return save(stored, events);
    }
    frame.index++;
    if (frame.index < frame.items.length) {
      // Each item starts clean: the body's steps run again.
      for (const id of loaded.bodies.get(frame.loopId) ?? []) delete state.data[id], delete state.joins?.[id];
      state.next = { nodeId: frame.entry, from: frame.loopId };
      return save(stored, events);
    }
    state.loops.pop();
    return leaveLoop(stored, loaded, events, loaded.index.byId.get(frame.loopId)!, frame);
  }

  /** Leave a step through `port`: mark the branches not taken, choose the next step. */
  async function proceed(stored: StoredRun, loaded: Loaded, events: RunEvent[], node: WorkflowNode, port: string): Promise<void> {
    const { run, state } = stored;
    const outs = loaded.index.out.get(node.id) ?? [];
    // Two or more connections from one output run their branches in parallel (FLW-14).
    const taken = outs.filter((e) => portOf(e) === port);
    const frame = state.loops[state.loops.length - 1];
    const body = frame ? loaded.bodies.get(frame.loopId) : undefined;
    // Steps reachable only through the outputs not taken are skipped — unless another branch can still reach them.
    const keep = new Set<string>(taken.flatMap((e) => [e.to, ...descendants(loaded.def, e.to, loaded.index)]));
    const elsewhere = (state.branches ?? []).flatMap((b) => (b.next ? [b.next.nodeId] : []));
    for (const e of outs) {
      // A loop's Each item (or Repeat) and Done aren't branches.
      if (taken.includes(e) || isLoopType(node.type)) continue;
      for (const id of [e.to, ...descendants(loaded.def, e.to, loaded.index)]) {
        if (keep.has(id) || run.steps[id] || (body && !body.has(id) && body.has(node.id)) || elsewhere.some((at) => reaches(loaded, at, id))) continue;
        run.steps[id] = { status: 'skipped', skipReason: 'branch', attempts: [] };
        events.push(event(run, 'step.skipped', id, { reason: 'branch' }));
      }
    }
    const nextId = taken[0]?.to;
    // The end of a loop body: this item or pass is done.
    if (frame && body?.has(node.id) && (!nextId || !body.has(nextId))) {
      return endIteration(stored, loaded, events, 'succeeded', state.data[node.id]);
    }
    if (taken.length > 1) {
      // Every connection becomes a branch; they take turns from the first.
      for (const e of taken) {
        (state.branches ??= []).push({ next: { nodeId: e.to, from: node.id }, loops: [], attempt: 0 });
        events.push(event(run, 'branch.started', e.to, { from: node.id, port }));
      }
      clearRunning(state);
      return save(stored, events);
    }
    if (!nextId && state.branches) return endBranch(stored, loaded, events, node.id, 'end');
    state.next = nextId ? { nodeId: nextId, from: node.id } : null;
    if (!nextId) return finish(stored, loaded, events, 'succeeded');
    return save(stored, events);
  }

  async function save(stored: StoredRun, events: RunEvent[]): Promise<void> {
    await commit(stored, events, undefined, true, [{ job: job(stored.run) }]);
  }

  /** Whether a branch at `from` can still reach `to`. */
  function reaches(loaded: Loaded, from: string, to: string): boolean {
    if (from === to) return true;
    let r = loaded.reach.get(from);
    if (!r) loaded.reach.set(from, (r = descendants(loaded.def, from, loaded.index)));
    return r.has(to);
  }

  /** The running branch ended: the run goes on with the others, or ends when it was the last. */
  async function endBranch(stored: StoredRun, loaded: Loaded, events: RunEvent[], nodeId: string, reason: 'end' | 'filtered' | 'joined'): Promise<void> {
    events.push(event(stored.run, 'branch.ended', nodeId, { reason }));
    clearRunning(stored.state);
    if (stored.state.branches) return settle(stored, loaded, events);
    return finish(stored, loaded, events, reason === 'filtered' ? 'filtered' : 'succeeded');
  }

  /**
   * The running branch stepped aside or ended. Lets a Merge
   * continue once no other branch can reach it, then runs the next ready
   * branch, waits for the earliest backoff, or — every branch waiting — waits.
   * Enqueues `extra` (wait jobs) once saved.
   */
  async function settle(stored: StoredRun, loaded: Loaded, events: RunEvent[], deliveries?: ApprovalDelivery[], extra: OutboxJob[] = []): Promise<void> {
    const { run, state } = stored;
    const now = clock.now();
    const list = state.branches ?? [];
    // A Merge waiting for every branch continues once none of the others can still arrive.
    for (const id of new Set(list.flatMap((b) => (b.join ? [b.join] : [])))) {
      const others = [...(state.next ? [state.next.nodeId] : []), ...list.filter((b) => b.join !== id && b.next).map((b) => b.next!.nodeId)];
      if (others.some((at) => reaches(loaded, at, id))) continue;
      const first = list.find((b) => b.join === id)!;
      delete first.join;
      state.joins![id].ready = true;
      state.branches = (state.branches ?? []).filter((b) => b === first || b.join !== id);
    }
    if (!state.next) {
      const i = (state.branches ?? []).findIndex((b) => isReady(b, state, now));
      if (i >= 0) runBranch(state, i);
    }
    if (state.branches && !state.branches.length) delete state.branches;
    if (!state.next && !state.branches) return finish(stored, loaded, events, 'succeeded');
    const times = (state.branches ?? []).map((b) => readyAt(b, state, now)).filter((t): t is number => t !== null);
    const at = state.next ? now : times.length ? Math.min(...times) : null;
    if (at === null) {
      if (!run.waits?.length) return finish(stored, loaded, events, 'failed', { code: 'run.corrupt', message: 'Every parallel branch is waiting, but for nothing' });
      run.status = 'waiting';
      run.waiting = run.waits[0];
      events.push(event(run, 'run.waiting', run.waiting.nodeId, { kind: run.waiting.kind, branches: run.waits.length }));
    }
    await commit(stored, events, deliveries, true, [...extra, ...(at !== null ? [{ job: job(run), runAt: at }] : [])]);
  }

  /** End the run (failed and timed-out runs start the error path). */
  async function finish(stored: StoredRun, loaded: Loaded, events: RunEvent[], status: RunStatus, error?: RunRecord['error']): Promise<void> {
    const { run, state } = stored;
    run.status = status;
    run.endedAt = nowIso();
    run.waiting = undefined;
    // Parallel branches that were waiting ask again if the run is retried (FLW-14).
    delete run.waits;
    delete state.resumes;
    for (const b of state.branches ?? []) delete b.waitId;
    state.next = null;
    if (error) run.error = { ...error, message: redact(error.message, state.secretsUsed ?? []) };
    await hashSensitive(stored);
    const type = `run.${status}` as RunEventType;
    events.push(event(run, type, error?.nodeId, error ? { error: run.error } : undefined));
    options.metrics?.counter('kw.runs.finished', 1, { status, mode: run.mode });
    // Continuing the run that started this one, or starting the error path, is a job saved with the end (G-02).
    const after = (run.parent && run.mode === 'production') || errorPathFor(run, loaded);
    if (after) state.after = true;
    if (!(await commit(stored, events, undefined, true, after ? [{ job: job(run) }] : []))) return;
    // The run's whole life as one span, recorded as it ends (G-25).
    const span = options.tracer?.startSpan(
      'kw.run',
      { 'kw.tenant': run.tenantId, 'kw.run': run.id, 'kw.workflow': run.workflowId, 'kw.run.mode': run.mode, 'kw.run.status': status, ...(run.version !== null ? { 'kw.workflow.version': run.version } : {}) },
      { parent: working.get(stored)?.span, startTime: Date.parse(run.startedAt ?? run.queuedAt) }
    );
    if (error) span?.recordError?.(Object.assign(new Error(run.error?.message ?? error.code), { name: error.code }));
    span?.end();
  }

  /** The error-path workflow a run that ended this way starts, if any. */
  function errorPathFor(run: RunRecord, loaded: Loaded): string | null {
    const errorPath = loaded.def.settings?.errorPath;
    return (run.status === 'failed' || run.status === 'timed_out') && errorPath?.workflowId && run.mode === 'production' && !run.errorPathOf ? errorPath.workflowId : null;
  }

  /**
   * What a run does once it has ended, as its own job so a crash can't skip
   * it: continue the run that started it, and start its
   * error path. Both are safe to repeat; a failure throws, and the
   * job tries again.
   */
  async function afterEnd(stored: StoredRun): Promise<void> {
    const { run } = stored;
    if (run.parent && run.mode === 'production') await resumeParent(run);
    const workflowId = errorPathFor(run, await load(run));
    if (workflowId) {
      const activation = await storage.getActivation(run.tenantId, workflowId);
      const target = activation && (await storage.getDefinition(run.tenantId, activation.definitionHash));
      if (!target) log.warn('The error-path workflow isn’t active', { workflowId });
      else {
        await start(target, { failedRun: { id: run.id, workflowId: run.workflowId, version: run.version }, failedStep: run.error?.nodeId ?? null, error: run.error }, {
          tenantId: run.tenantId,
          idempotencyKey: `errorPath:${run.id}`,
          errorPathOf: run.id,
          ...(run.subjects ? { subjects: run.subjects } : {}),
        }).catch((e) => {
          // A definition that can't run never will; anything else is tried again.
          if (e instanceof InvalidDefinitionError || !classify(e).retryable) log.error('The error path couldn’t start', { error: String(e) });
          else throw e;
        });
      }
    }
    delete stored.state.after;
    await commit(stored, []);
  }

  /** Replaces values the host marked "don't store" with their hash. */
  async function hashSensitive(stored: StoredRun): Promise<void> {
    const { run, state } = stored;
    const list = typeof options.dontStore === 'function' ? options.dontStore({ tenantId: run.tenantId, workflowId: run.workflowId }) : options.dontStore;
    const paths = (list ?? []).map(splitPath).filter((p) => p.length);
    if (!paths.length) return;
    const hashed = new Set<string>();
    const outputBefore = canonicalJson(run.output ?? null);
    let outputFrom: string | null = null;
    for (const [stepId, ...rest] of paths) {
      if (stepId === 'vars') {
        const next = hashAt(state.vars, rest) as Record<string, unknown>;
        if (next !== state.vars) (state.vars = next), hashed.add(['vars', ...rest].join('.'));
        continue;
      }
      const rec = run.steps[stepId];
      const apply = (v: unknown) => hashAt(v, rest);
      let hit = false;
      if (stepId === run.trigger.nodeId) {
        const next = apply(run.input);
        if (next !== run.input) (run.input = next), (hit = true);
      }
      if (rec?.output !== undefined) {
        if (canonicalJson(rec.output) === outputBefore) outputFrom = stepId;
        const next = apply(rec.output);
        if (next !== rec.output) (rec.output = next), (hit = true);
      } else if (rec?.outputRef) {
        const text = await storage.getBlob(run.tenantId, rec.outputRef);
        if (text != null) {
          const value = JSON.parse(text) as unknown;
          const next = apply(value);
          if (next !== value) {
            const wasOutput = run.output && (run.output as { $ref?: string }).$ref === rec.outputRef;
            rec.outputRef = await storage.putBlob(run.tenantId, run.id, JSON.stringify(next));
            await storage.deleteBlob?.(run.tenantId, (state.data[stepId] as { $ref: string }).$ref);
            state.data[stepId] = { $ref: rec.outputRef };
            if (wasOutput) run.output = { $ref: rec.outputRef };
            hit = true;
          }
        }
      }
      if (state.data[stepId] !== undefined && !(state.data[stepId] as { $ref?: string })?.$ref) state.data[stepId] = apply(state.data[stepId]);
      if (rec?.iterations) rec.iterations = rec.iterations.map((it) => ({ ...it, output: apply(it.output) }));
      if (hit) hashed.add([stepId, ...rest].join('.'));
    }
    if (outputFrom) run.output = run.steps[outputFrom].output;
    if (hashed.size) run.hashedPaths = [...hashed];
  }

  /* ------------------------------ run actions ------------------------------ */

  async function mustGet(tenantId: string, runId: string): Promise<StoredRun> {
    const s = await storage.getRun(tenantId, runId);
    if (!s) throw new RunStateError(`No run ${runId} for this tenant`);
    return s;
  }

  /**
   * Retries an action until its save wins, re-reading the run each time.
   * `change` adds the jobs the action needs to `jobs`; they are queued with
   * the save. For a job's own work, `work` is the job, acked with it.
   */
  async function act(tenantId: string, runId: string, change: (s: StoredRun, jobs: OutboxJob[]) => RunEvent[] | null, work?: Work): Promise<RunRecord> {
    for (let i = 0; i < 5; i++) {
      const s = await mustGet(tenantId, runId);
      if (work) working.set(s, work);
      const jobs: OutboxJob[] = [];
      const events = change(s, jobs);
      if (!events) return s.run;
      if (await commit(s, events, undefined, false, jobs)) return s.run;
      if (work?.lost) return s.run;
    }
    throw new RunStateError('The run kept changing; try again');
  }

  async function cancel(tenantId: string, runId: string, by: string | Actor = 'host'): Promise<RunRecord> {
    const who = actorOf(by).id;
    let children: string[] = [];
    const run = await act(tenantId, runId, (s, jobs) => {
      children = pendingWaits(s.run).flatMap((w) => (w.kind === 'workflow' && w.child ? [w.child] : []));
      if (FINAL_STATUSES.includes(s.run.status)) throw new RunStateError(`The run already ${s.run.status}`);
      s.run.status = 'cancelled';
      delete s.run.held;
      s.run.endedAt = nowIso();
      s.run.waiting = undefined;
      delete s.run.waits;
      s.state.next = null;
      // A run that a Run workflow step started lets it go on (FLW-15), from a job saved with the cancel (G-02).
      if (s.run.parent && s.run.mode === 'production') {
        s.state.after = true;
        jobs.push({ job: job(s.run) });
      }
      return [event(s.run, 'run.cancelled', undefined, { by: who })];
    });
    controllers.get(runId)?.abort();
    await audit(tenantId, by, 'run.cancelled', runTarget(run));
    // The runs its Run workflow steps were waiting for stop too.
    for (const child of children) await cancel(tenantId, child, { type: 'system', id: 'parent-cancelled' }).catch(() => undefined);
    return run;
  }

  async function pause(tenantId: string, runId: string, by: string | Actor = 'host'): Promise<RunRecord> {
    const run = await act(tenantId, runId, (s) => {
      if (!['queued', 'running', 'waiting'].includes(s.run.status)) throw new RunStateError(`A ${s.run.status} run can’t be paused`);
      (s.state as RunState & { pausedFrom?: RunStatus }).pausedFrom = s.run.status;
      s.run.status = 'paused';
      return [event(s.run, 'run.paused', undefined, { by: actorOf(by).id })];
    });
    await audit(tenantId, by, 'run.paused', runTarget(run));
    return run;
  }

  /** Continues a paused run from its saved state. */
  async function resume(tenantId: string, runId: string, by: string | Actor = 'host'): Promise<RunRecord> {
    return (await resumeRun(tenantId, runId, by, false))!;
  }

  /**
   * Continues the runs the host's pause switch held, of one
   * workflow or the whole tenant, each from its saved state. Runs still
   * switched off, and runs paused by hand, stay paused. Returns how many.
   */
  async function resumeHeld(tenantId: string, o: { workflowId?: string; by?: string | Actor } = {}): Promise<number> {
    let n = 0;
    let cursor: string | undefined;
    do {
      const page = await storage.listRuns(tenantId, { status: 'paused', ...(o.workflowId ? { workflowId: o.workflowId } : {}) }, { cursor, limit: 200 });
      for (const r of page.items) if (!(await options.paused?.(tenantId, r.workflowId)) && (await resumeRun(tenantId, r.id, o.by ?? 'host', true))) n++;
      cursor = page.cursor;
    } while (cursor);
    return n;
  }

  /** Resumes a paused run — with `held`, only one the pause switch held; null when it wasn't. */
  async function resumeRun(tenantId: string, runId: string, by: string | Actor, held: boolean): Promise<RunRecord | null> {
    let skipped = false;
    const run = await act(tenantId, runId, (s, jobs) => {
      const st = s.state as RunState & { pausedFrom?: RunStatus; held?: boolean };
      if (held && (s.run.status !== 'paused' || !st.held)) {
        skipped = true;
        return null;
      }
      if (s.run.status !== 'paused') throw new RunStateError(`Only a paused run can be resumed; this one is ${s.run.status}`);
      // Still waiting if the wait hasn't ended while paused; not yet started if it never had.
      s.run.status = st.pausedFrom === 'waiting' && s.run.waiting ? 'waiting' : st.pausedFrom === 'queued' && !s.run.startedAt ? 'queued' : 'running';
      delete st.held;
      delete s.run.held;
      // Past a breakpoint, the step it paused before runs once (TST-12).
      if (st.test?.pausedAt) {
        st.test.released = st.test.pausedAt;
        delete st.test.pausedAt;
      }
      delete st.pausedFrom;
      if (s.run.status !== 'waiting') jobs.push({ job: job(s.run) });
      return [event(s.run, 'run.resumed', undefined, { by: actorOf(by).id })];
    });
    if (skipped) return null;
    await audit(tenantId, by, 'run.resumed', runTarget(run));
    return run;
  }

  /** Re-runs a failed run from the step that failed, on its original version. */
  async function retry(tenantId: string, runId: string, by: string | Actor = 'host'): Promise<RunRecord> {
    let fromStep: string | null = null;
    const run = await act(tenantId, runId, (s, jobs) => {
      if (s.run.status !== 'failed' && s.run.status !== 'timed_out') throw new RunStateError('Only a failed run can be retried');
      const nodeId = s.run.error?.nodeId;
      fromStep = nodeId ?? null;
      if (!nodeId) throw new RunStateError('The run didn’t fail at a step, so there’s nowhere to retry from');
      if (s.run.hashedPaths?.length) throw new RunStateError('Some of the run’s data wasn’t stored, so it can’t be retried');
      s.state.next = { nodeId };
      s.state.attempt = 0;
      s.state.retrying = true;
      s.run.status = 'queued';
      s.run.error = undefined;
      s.run.endedAt = undefined;
      s.run.activeMs = 0;
      s.run.startedAt = nowIso();
      delete s.state.after;
      jobs.push({ job: job(s.run) });
      return [event(s.run, 'run.queued', nodeId, { retry: true, by: actorOf(by).id })];
    });
    // The step it retries from, read before the retry cleared the error (RUN-14).
    await audit(tenantId, by, 'run.retried', runTarget(run), { fromStep });
    return run;
  }

  /**
   * Continues a failed run past the step that failed, with an output an
   * operator entered. The output must fit the step's output schema;
   * the run takes `port` (default the step's first output). Recorded as an
   * audit event.
   */
  async function skip(tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor }): Promise<RunRecord> {
    const current = await mustGet(tenantId, runId);
    const nodeId = current.run.error?.nodeId;
    if (current.run.status !== 'failed' && current.run.status !== 'timed_out') throw new RunStateError('Only a failed run can skip a step');
    if (!nodeId) throw new RunStateError('The run didn’t fail at a step, so there’s none to skip');
    if (current.run.hashedPaths?.length) throw new RunStateError('Some of the run’s data wasn’t stored, so it can’t continue');
    const def = await storage.getDefinition(tenantId, current.run.definitionHash);
    const node = def?.nodes.find((n) => n.id === nodeId);
    const manifest = node && registry.get(node.type);
    if (!node || !manifest) throw new RunStateError('The failed step isn’t in the run’s version');
    const ports = portsOf(manifest, node.settings).map((p) => p.id);
    const port = o.port ?? ports[0] ?? 'out';
    if (!ports.includes(port)) throw new RunStateError(`“${node.name ?? node.id}” has no output “${port}”`);
    const issues = schemaIssues(manifest.output, o.output);
    if (issues.length) throw new OutputSchemaError(issues);
    const who = actorOf(o.by ?? 'host');
    const run = await act(tenantId, runId, (s, jobs) => {
      if ((s.run.status !== 'failed' && s.run.status !== 'timed_out') || s.run.error?.nodeId !== nodeId) throw new RunStateError('The run changed; reload it');
      s.state.next = { nodeId };
      s.state.skip = { nodeId, output: o.output, port, by: who.id };
      s.state.attempt = 0;
      s.run.status = 'queued';
      s.run.error = undefined;
      s.run.endedAt = undefined;
      delete s.state.after;
      jobs.push({ job: job(s.run) });
      return [event(s.run, 'run.queued', nodeId, { skip: true, by: who.id })];
    });
    await audit(tenantId, who, 'run.step_skipped', runTarget(run), { stepId: nodeId, port });
    return run;
  }

  /** A run as one redacted JSON file for a support ticket. */
  async function exportRun(tenantId: string, runId: string, o: { sensitive?: readonly string[] } = {}): Promise<RunExport> {
    const s = await mustGet(tenantId, runId);
    return runExport({ run: s.run, events: await storage.listEvents(tenantId, runId), definition: await storage.getDefinition(tenantId, s.run.definitionHash), sensitive: o.sensitive, now: new Date(clock.now()) });
  }

  /**
   * Moves waiting and paused runs of a workflow to another version:
   * an explicit, audited operation, never automatic. `mapping` renames step
   * IDs from the old version to the new; unmapped IDs stay as they are. A run
   * moves only if every step it is waiting, paused or looping at exists in
   * the new version as the same kind of step; the others stay on their
   * version, each with the reason. Only `runIds`, when given.
   */
  async function migrateRuns(
    tenantId: string,
    o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor }
  ): Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string }> }> {
    checkDefinitionSize(o.to, limitsFor(tenantId));
    const { definition } = migrate(o.to, registry);
    // The tenant's allowed steps apply, as they do when a run starts (G-31).
    const allowed = await options.allowedSteps?.(tenantId);
    const errors = validate(definition, { registry, allowedSteps: allowed ?? null }).issues.filter((i) => i.level === 'error');
    if (errors.length) throw new InvalidDefinitionError(errors);
    if (definition.id !== o.workflowId) throw new RunStateError(`This is workflow ${definition.id}, not ${o.workflowId}`);
    // Two steps can't become one: their records and outputs would overwrite each other (G-31).
    const targets = new Map<string, string>();
    for (const [from, to] of Object.entries(o.mapping ?? {})) {
      const other = targets.get(to);
      if (other !== undefined) throw new RunStateError(`“${other}” and “${from}” both map to “${to}”; map each step to a step of its own`);
      targets.set(to, from);
    }
    const hash = definitionHash(definition);
    await storage.putDefinition(tenantId, hash, definition);
    const target = new Map(definition.nodes.map((n) => [n.id, n]));
    const map = (id: string) => o.mapping?.[id] ?? id;
    const who = actorOf(o.by ?? 'host');
    const migrated: string[] = [];
    const skipped: Array<{ runId: string; reason: string }> = [];
    const ids: string[] = [];
    if (o.runIds) ids.push(...o.runIds);
    else {
      let cursor: string | undefined;
      do {
        const page = await storage.listRuns(tenantId, { workflowId: o.workflowId, status: ['waiting', 'paused'] }, { cursor, limit: 200 });
        ids.push(...page.items.map((r) => r.id));
        cursor = page.cursor;
      } while (cursor);
    }
    const olds = new Map<string, WorkflowDefinition | null>();
    for (const runId of ids) {
      try {
        // The version the run is on, to check each step keeps its kind.
        const hashNow = (await storage.getRun(tenantId, runId))?.run.definitionHash;
        if (hashNow && !olds.has(hashNow)) {
          const d = await storage.getDefinition(tenantId, hashNow);
          olds.set(hashNow, d ? migrate(d, registry).definition : null);
        }
        let reason: string | null = null;
        const run = await act(tenantId, runId, (s) => {
          reason = null;
          const { run: r, state } = s;
          if (r.workflowId !== o.workflowId) return (reason = 'It is a run of another workflow'), null;
          if (!['waiting', 'paused'].includes(r.status)) return (reason = `It is ${r.status}; only waiting and paused runs move`), null;
          if (r.definitionHash === hash) return (reason = 'It is already on this version'), null;
          // Every step the run is at must be in the new version, as the same kind of step.
          const old = olds.get(r.definitionHash);
          const at = new Set<string>([
            ...pendingWaits(r).map((w) => w.nodeId),
            ...(state.next ? [state.next.nodeId] : []),
            ...(state.branches ?? []).flatMap((b) => [...(b.next ? [b.next.nodeId] : []), ...b.loops.flatMap((f) => [f.loopId, f.entry])]),
            ...state.loops.flatMap((f) => [f.loopId, f.entry]),
            ...Object.keys(state.joins ?? {}),
          ]);
          for (const id of at) {
            const now = target.get(map(id));
            const was = old?.nodes.find((n) => n.id === id) ?? null;
            if (!now) return (reason = `“${id}” isn’t in the new version`), null;
            if (was && was.type !== now.type) return (reason = `“${id}” is a different kind of step in the new version`), null;
          }
          // A step mapped onto one the run already has, and that isn't moving itself, would overwrite it (G-31).
          for (const [to, from] of targets) if (to !== from && (r.steps[to] || state.data[to] !== undefined) && !Object.prototype.hasOwnProperty.call(o.mapping ?? {}, to)) return (reason = `“${from}” would move onto “${to}”, which this run already has`), null;
          const rename = <T>(rec: Record<string, T>) => Object.fromEntries(Object.entries(rec).map(([k, v]) => [map(k), v]));
          const fromVersion = r.version;
          const fromHash = r.definitionHash;
          r.steps = rename(r.steps);
          state.data = rename(state.data);
          if (state.joins) state.joins = rename(state.joins);
          const remap = (n: RunState['next']) => (n ? { nodeId: map(n.nodeId), ...(n.from ? { from: map(n.from) } : {}) } : n);
          state.next = remap(state.next);
          const frames = (fs: RunState['loops']) => fs.map((f) => ({ ...f, loopId: map(f.loopId), entry: map(f.entry) }));
          state.loops = frames(state.loops);
          if (state.branches) state.branches = state.branches.map((b) => ({ ...b, next: remap(b.next), loops: frames(b.loops), ...(b.join ? { join: map(b.join) } : {}) }));
          for (const w of pendingWaits(r)) w.nodeId = map(w.nodeId);
          r.definitionHash = hash;
          r.version = definition.version ?? null;
          r.schemaVersion = definition.schemaVersion;
          r.migratedFrom = [...(r.migratedFrom ?? []), { version: fromVersion, definitionHash: fromHash, at: nowIso(), by: who.id }];
          return [event(r, 'run.migrated', undefined, { fromVersion, toVersion: r.version, by: who.id })];
        });
        if (reason) skipped.push({ runId, reason });
        else {
          migrated.push(runId);
          await audit(tenantId, who, 'run.migrated', runTarget(run), { toVersion: run.version, mapping: o.mapping ?? {} });
        }
      } catch (e) {
        skipped.push({ runId, reason: e instanceof Error ? e.message : String(e) });
      }
    }
    return { migrated, skipped };
  }

  /**
   * Starts a failed run again on the workflow's current version —
   * the active one, or `definition` — with the same input. The new run
   * records the run it repeats and that run's version in `rerunOf`, and its
   * own version as usual.
   */
  async function rerun(tenantId: string, runId: string, o: { definition?: unknown; by?: string | Actor } = {}): Promise<RunRecord> {
    const s = await mustGet(tenantId, runId);
    if (s.run.status !== 'failed' && s.run.status !== 'timed_out') throw new RunStateError('Only a failed run can be run again on the current version');
    if (s.run.hashedPaths?.length) throw new RunStateError('Some of the run’s data wasn’t stored, so it can’t run again');
    let def = o.definition;
    if (def === undefined) {
      const a = await storage.getActivation(tenantId, s.run.workflowId);
      def = a ? await storage.getDefinition(tenantId, a.definitionHash) : null;
    }
    if (!def) throw new RunStateError('The workflow has no active version to run on');
    const run = await start(def, s.run.input, { tenantId, mode: s.run.mode, testMode: s.run.testMode, rerunOf: { runId, version: s.run.version, definitionHash: s.run.definitionHash }, ...(s.run.subjects ? { subjects: s.run.subjects } : {}) });
    await audit(tenantId, o.by, 'run.rerun', runTarget(run), { rerunOf: runId, fromVersion: s.run.version, toVersion: run.version });
    return run;
  }

  /** Starts a new run with an earlier run's input, linked to it. */
  async function replay(tenantId: string, runId: string, by: string | Actor = 'host'): Promise<RunRecord> {
    const s = await mustGet(tenantId, runId);
    const def = await storage.getDefinition(tenantId, s.run.definitionHash);
    if (!def) throw new RunStateError('The run’s definition is gone');
    if (s.run.hashedPaths?.length) throw new RunStateError('Some of the run’s data wasn’t stored, so it can’t be replayed');
    const run = await start(def, s.run.input, { tenantId, mode: s.run.mode, testMode: s.run.testMode, replayOf: runId, ...(s.run.subjects ? { subjects: s.run.subjects } : {}) });
    await audit(tenantId, by, 'run.replayed', runTarget(run), { replayOf: runId });
    return run;
  }

  /** Continues a waiting approval with a resume token, exactly once. */
  /** The answers to keep, or a DecisionValuesError. */
  function decisionValues(w: WaitRecord, values: unknown, decision: 'approved' | 'rejected'): Record<string, unknown> | undefined {
    if (!w.form) return undefined;
    const r = (options.checkDecision ?? ((f, v) => checkDecisionValues(f, v)))(w.form, values, decision);
    if (r.issues.length) throw new DecisionValuesError(r.issues);
    return r.values;
  }

  async function resumeWait(token: string, payload: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown } = {}): Promise<RunRecord> {
    const hash = sha256(String(token));
    const found = await storage.findTokenWait(hash);
    if (!found) {
      // Its request may have expired since (RUN-26): the token says when.
      const expires = parseInt(String(token).split('.')[1] ?? '', 36) * 1000;
      throw expires <= clock.now() ? expiredError(expires) : new TokenError('token.invalid', 'This link has already been used, or never existed');
    }
    await inbound({ tenantId: found.tenantId, kind: 'resume' });
    let callback = false;
    let decidedBy: string | undefined;
    const run = await act(found.tenantId, found.runId, (s, jobs) => {
      const w = pendingWaits(s.run).find((x) => x.tokenHashes?.includes(hash));
      if (!w) throw new TokenError('token.used', 'This request has already been decided');
      if (w.deadline && Date.parse(w.deadline) <= clock.now()) throw expiredError(Date.parse(w.deadline));
      // An outside system calling back a custom step (EMB-20): the payload goes to the handler.
      if (w.kind === 'callback') {
        callback = true;
        if (release(s, w, { by: 'callback', payload })) jobs.push({ job: job(s.run) });
        return [event(s.run, 'run.resumed', w.nodeId, { by: 'callback' })];
      }
      const decision = payload.decision === 'rejected' ? 'rejected' : 'approved';
      const values = decisionValues(w, payload.values, decision);
      // A token names its approver (FLW-12, G-17); an older single token is the request's one approver. Never the caller's say-so.
      const by = w.tokenApprovers?.[hash] ?? w.approver;
      decidedBy = by;
      const d = decideOn(s, w, by, decision, payload.comment ?? null, values);
      if (!d.resume) return d.events;
      if (release(s, w, { by: 'decision', payload: decidesAlone(w, by) ? { ...payload, ...d.resume } : d.resume })) jobs.push({ job: job(s.run) });
      return [...d.events, event(s.run, 'run.resumed', w.nodeId, { by: 'decision' })];
    });
    if (callback) return run;
    await audit(found.tenantId, decidedBy ? { type: 'user', id: decidedBy } : { type: 'system', id: 'approval-link' }, 'approval.decided', runTarget(run), {
      decision: payload.decision === 'rejected' ? 'rejected' : 'approved',
    });
    return run;
  }

  /**
   * Decides a waiting approval from the host's own UI, by run ID rather than
   * a link token, once. The host checks the person may decide.
   */
  async function decide(
    tenantId: string,
    runId: string,
    decision: 'approved' | 'rejected',
    byOrOptions: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean } = 'host',
    commentArg?: string
  ): Promise<RunRecord> {
    await inbound({ tenantId, kind: 'resume' });
    const o = typeof byOrOptions === 'object' && !('type' in byOrOptions) ? byOrOptions : { by: byOrOptions, comment: commentArg };
    const who = actorOf(o.by ?? 'host');
    const comment = o.comment;
    const nodeId = 'nodeId' in o ? o.nodeId : undefined;
    const run = await act(tenantId, runId, (s, jobs) => {
      // Parallel branches can wait for several approvals at once (FLW-14): `nodeId` says which.
      const open = pendingWaits(s.run).filter((x) => x.kind === 'approval' && (!nodeId || x.nodeId === nodeId));
      if (!open.length) throw new RunStateError('The run isn’t waiting for an approval');
      if (open.length > 1) throw new RunStateError('The run is waiting for more than one approval; say which step with nodeId');
      const w = open[0];
      if (w.deadline && Date.parse(w.deadline) <= clock.now()) throw expiredError(Date.parse(w.deadline));
      // The one deciding must be one of the step's approvers, as with a link's token (G-17); `override` lets the host decide for them, audited so.
      if (!('override' in o && o.override) && !approversOf(w).includes(who.id)) throw new RunStateError(`“${who.id}” isn’t one of this request’s approvers`);
      const values = decisionValues(w, 'values' in o ? o.values : undefined, decision);
      const d = decideOn(s, w, who.id, decision, comment ?? null, values);
      if (!d.resume) return d.events;
      if (release(s, w, { by: 'decision', payload: d.resume })) jobs.push({ job: job(s.run) });
      return [...d.events, event(s.run, 'run.resumed', w.nodeId, { by: 'decision' })];
    });
    await audit(tenantId, who, 'approval.decided', runTarget(run), { decision, ...('override' in o && o.override ? { override: true } : {}) });
    return run;
  }

  /**
   * The host's app emitted an event: start every active
   * workflow listening for it, and continue every run waiting for it.
   */
  async function emit(type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string }): Promise<{ started: RunRecord[]; resumed: string[] }> {
    await inbound({ tenantId: o.tenantId, kind: 'event' });
    // A registered event's payload must fit its schema (CAT-05).
    const bad = schemaIssues(registry.event(type)?.payload, payload, 'payload');
    if (bad.length) throw new InputError(bad.map((m) => ({ field: m.slice(0, m.indexOf(':')), message: `${type}: ${m}` })));
    const emittedAt = nowIso();
    const started: RunRecord[] = [];
    for (const a of await storage.findEventListeners(o.tenantId, type)) {
      const def = await storage.getDefinition(o.tenantId, a.definitionHash);
      if (!def) continue;
      // A trigger of the host's own (EMB-19) gets the payload itself, as its manifest describes it.
      const own = def.nodes.some((n) => n.type !== 'trigger.event' && registry.get(n.type)?.event === type);
      started.push(await start(def, own ? payload : { type, payload, emittedAt }, { tenantId: o.tenantId, source: 'event', ...(o.idempotencyKey ? { idempotencyKey: `${type}:${o.idempotencyKey}` } : {}) }));
    }
    const resumed: string[] = [];
    for (const { runId, wait } of await storage.findEventWaits(o.tenantId, type, payload)) {
      if (!wait.event || String(payload[wait.event.matchKey]) !== wait.event.matchValue || wait.since > emittedAt) continue;
      try {
        let hit = false;
        await act(o.tenantId, runId, (s, jobs) => {
          const w = pendingWaits(s.run).find((x) => x.id === wait.id);
          if (!w) return null;
          hit = true;
          if (release(s, w, { by: 'event', payload: { type, payload, receivedAt: emittedAt } })) jobs.push({ job: job(s.run) });
          return [event(s.run, 'run.resumed', wait.nodeId, { by: 'event' })];
        });
        if (hit) resumed.push(runId);
      } catch (err) {
        log.warn('Couldn’t resume a run waiting for an event', { runId, error: String(err) });
      }
    }
    return { started, resumed };
  }

  /* --------------------------- activation (VER-09) --------------------------- */

  /** Turns a published version's schedule, event listener and webhook route on. */
  async function activate(input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor }): Promise<Activation> {
    checkDefinitionSize(input, limitsFor(o.tenantId));
    const { definition } = migrate(input, registry);
    const allowed = await options.allowedSteps?.(o.tenantId);
    const errors = validate(definition, { registry, allowedSteps: allowed ?? null }).issues.filter((i) => i.level === 'error');
    if (errors.length) throw new InvalidDefinitionError(errors);
    const hash = definitionHash(definition);
    await storage.putDefinition(o.tenantId, hash, definition);
    const trigger = definition.nodes.find((n) => registry.get(n.type)?.trigger)!;
    // The app event it starts on (CAT-05, EMB-19): an App event step's, or a custom trigger's own.
    const listens = trigger.type === 'trigger.event' ? trigger.settings.event : registry.get(trigger.type)?.event;
    const activation: Activation = { tenantId: o.tenantId, workflowId: definition.id, definitionHash: hash, version: definition.version ?? null, activatedAt: nowIso(), ...(typeof listens === 'string' ? { event: listens } : {}) };
    await storage.setActivation(activation);
    if (trigger.type === 'trigger.schedule') {
      const tz = String(trigger.settings.timezone ?? definition.settings?.timezone ?? 'UTC');
      const next = nextRuns(String(trigger.settings.cron), tz, 1, new Date(clock.now()))[0];
      await storage.putSchedule({ tenantId: o.tenantId, workflowId: definition.id, definitionHash: hash, cron: String(trigger.settings.cron), timezone: tz, missed: o.missed ?? 'once', nextAt: next.toISOString() });
    } else await storage.deleteSchedule(o.tenantId, definition.id);
    await audit(o.tenantId, o.by, 'workflow.activated', { type: 'workflow', id: definition.id }, { version: activation.version, definitionHash: hash });
    return activation;
  }

  async function deactivate(tenantId: string, workflowId: string, by: string | Actor = 'host'): Promise<void> {
    await storage.setActivation({ tenantId, workflowId, definitionHash: null });
    await storage.deleteSchedule(tenantId, workflowId);
    await audit(tenantId, by, 'workflow.deactivated', { type: 'workflow', id: workflowId });
  }

  /* ---------------------------- tenant data (TEN-11) ---------------------------- */

  /** Deletes runs matching the filter, with their events and stored payloads; unfinished runs only when the filter names their status. */
  async function deleteRuns(tenantId: string, filter: RunFilter = {}, by: string | Actor = 'host'): Promise<number> {
    const n = await storage.deleteRuns(tenantId, filter);
    await audit(tenantId, by, 'runs.deleted', { type: 'tenant', id: tenantId }, { filter, count: n });
    return n;
  }

  /**
   * Erases a data subject (GDPR): every run of the tenant whose `subjects`
   * include `subject`, in any status, with its events, wait tokens and
   * stored outputs. A step running for one of them at the time fails to save
   * and stops. Audited as `runs.deleted`. Returns how many runs it deleted.
   */
  async function eraseSubject(tenantId: string, subject: string, by: string | Actor = 'host'): Promise<number> {
    if (!subject) throw new RunStateError('eraseSubject() needs a subject key');
    const n = await storage.deleteRuns(tenantId, { subject, status: ['queued', 'running', 'waiting', 'paused', ...FINAL_STATUSES] });
    await audit(tenantId, by, 'runs.deleted', { type: 'tenant', id: tenantId }, { subject, count: n });
    return n;
  }

  /** Everything stored for a tenant, as JSON. */
  async function exportTenant(tenantId: string, by: string | Actor = 'host'): Promise<TenantExport> {
    if (!storage.exportTenant) throw new RunStateError('This storage adapter can’t export a tenant’s data');
    const data = await storage.exportTenant(tenantId);
    await audit(tenantId, by, 'tenant.exported', { type: 'tenant', id: tenantId }, { runs: data.runs.length });
    return { schema: 'kw.tenant-export/1', tenantId, exportedAt: nowIso(), ...data };
  }

  /**
   * Deletes everything stored for a tenant — runs, events, wait tokens,
   * stored payloads, definitions, activations, schedules and queued jobs —
   * leaving nothing behind in the reference adapters. Runs a worker
   * is executing right now fail to save and stop.
   */
  async function deleteTenant(tenantId: string, by: string | Actor = 'host'): Promise<void> {
    if (!storage.deleteTenant || !queue.deleteTenant) throw new RunStateError('These adapters can’t delete a tenant’s data');
    await queue.deleteTenant(tenantId);
    await storage.deleteTenant(tenantId);
    for (const [runId, c] of controllers) if (tenantOf.get(runId) === tenantId) c.abort();
    await audit(tenantId, by, 'tenant.deleted', { type: 'tenant', id: tenantId });
  }

  /**
   * Starts runs for due schedule ticks, once per tick however many workers
   * run this. Each tick's run starts before the schedule
   * moves on, with the tick in its idempotency key: a crash or a
   * failed start leaves the tick due, and starting it again finds the run.
   * Claims due schedules a batch at a time when the storage can, and starts
   * up to `concurrency` (16) at once.
   */
  async function runSchedules(o: { batch?: number; concurrency?: number; maxBatches?: number } = {}): Promise<number> {
    const now = new Date(clock.now());
    const batch = o.batch ?? 100;
    let started = 0;
    // Due schedules are claimed a batch at a time, so workers running this at once share them out (G-27).
    for (let round = 0; round < (o.maxBatches ?? 50); round++) {
      const due = storage.claimSchedules ? await storage.claimSchedules(now.toISOString(), batch, 30_000) : await storage.dueSchedules(now.toISOString(), batch);
      if (!due.length) break;
      const counts = await pool(due, o.concurrency ?? 16, (s) => fireSchedule(s, now));
      started += counts.reduce((a, b) => a + b, 0);
      // Without claims every pass reads the same schedules: one pass is all there is.
      if (!storage.claimSchedules || due.length < batch) break;
    }
    return started;
  }

  /** Runs `fn` on each item, at most `n` at once. */
  async function pool<T, R>(items: T[], n: number, fn: (item: T) => Promise<R>): Promise<R[]> {
    const out: R[] = new Array(items.length);
    let next = 0;
    await Promise.all(
      Array.from({ length: Math.min(n, items.length) }, async () => {
        while (next < items.length) {
          const i = next++;
          out[i] = await fn(items[i]);
        }
      })
    );
    return out;
  }

  /** Starts a due schedule's ticks, then moves it on: how many runs it started. */
  async function fireSchedule(s: ScheduleRecord, now: Date): Promise<number> {
    // Paused (RUN-16): the ticks wait, and the missed-schedule policy decides once it resumes.
    if (await options.paused?.(s.tenantId, s.workflowId)) return 0;
    const ticks: Date[] = [new Date(s.nextAt)];
    for (const t of nextRuns(s.cron, s.timezone, 100, new Date(s.nextAt))) {
      if (t.getTime() > now.getTime()) break;
      ticks.push(t);
    }
    const following = nextRuns(s.cron, s.timezone, 1, now)[0];
    const late = (t: Date) => now.getTime() - t.getTime() > 60_000;
    const fire = s.missed === 'all' ? ticks : s.missed === 'skip' ? ticks.filter((t) => !late(t)) : [ticks[ticks.length - 1]];
    const runs: RunRecord[] = [];
    try {
      const def = await storage.getDefinition(s.tenantId, s.definitionHash);
      for (const t of def ? fire : []) {
        const r = await startDetailed(def, { firedAt: t.toISOString(), cron: s.cron, timezone: s.timezone }, { tenantId: s.tenantId, source: 'schedule', idempotencyKey: `schedule:${t.toISOString()}` });
        if (r.created) runs.push(r.run);
      }
    } catch (e) {
      // A definition that can't run, or a refused start, never will: the tick passes. Anything else is tried again.
      log.error('A scheduled run couldn’t start', { tenantId: s.tenantId, workflowId: s.workflowId, error: String(e) });
      if (!(e instanceof InvalidDefinitionError) && !(e instanceof QuotaError) && classify(e).retryable) return 0;
    }
    if (!following || !(await storage.advanceSchedule(s.tenantId, s.workflowId, s.nextAt, following.toISOString()))) return 0;
    const dummy = { tenantId: s.tenantId, id: '', workflowId: s.workflowId, version: null } as unknown as RunRecord;
    publish(ticks.filter((t) => !fire.includes(t)).map((t) => event(dummy, 'schedule.missed', undefined, { due: t.toISOString() })));
    for (const run of runs) publish([event(run, 'schedule.fired', undefined, { due: (run.input as { firedAt: string }).firedAt })]);
    return runs.length;
  }

  /**
   * Finds runs that lost their job and gives them one again: queued
   * or running runs no one has saved for `quietMs` that have no job, and
   * waits whose time passed `quietMs` ago with no job to end them. Each fix
   * is a save, so a run that moved meanwhile is left alone. Needs
   * `StorageAdapter.stuckRuns` and `QueueAdapter.jobsFor`; `work()` calls it
   * every `sweepEveryMs`. Returns how many runs it gave a job.
   */
  async function sweep(o: { quietMs?: number; limit?: number } = {}): Promise<number> {
    if (!storage.stuckRuns || !queue.jobsFor) throw new RunStateError('Sweeping needs StorageAdapter.stuckRuns and QueueAdapter.jobsFor');
    const quietBefore = clock.now() - (o.quietMs ?? 10 * 60_000);
    let fixed = 0;
    for (const { tenantId, runId } of await storage.stuckRuns({ quietBefore: new Date(quietBefore).toISOString(), limit: o.limit ?? 200 })) {
      try {
        const queued = await queue.jobsFor(tenantId, runId);
        let added = false;
        await act(tenantId, runId, (s, jobs) => {
          added = false;
          const { run } = s;
          if ((run.status === 'queued' || run.status === 'running') && !queued.some((j) => j.kind === 'advance')) jobs.push({ job: job(run) });
          for (const w of FINAL_STATUSES.includes(run.status) ? [] : pendingWaits(run)) {
            const kind = w.resumeAt ? 'wake' : 'deadline';
            const at = Date.parse(w.resumeAt ?? w.deadline ?? '');
            if (at < quietBefore && !queued.some((j) => j.waitId === w.id && (j.kind === 'wake' || j.kind === 'deadline'))) jobs.push({ job: { ...job(run), kind, waitId: w.id } });
          }
          if (!jobs.length) return null;
          added = true;
          return [];
        });
        if (added) {
          fixed++;
          log.warn('A run had lost its job; it has one again', { tenantId, runId });
          options.metrics?.counter('kw.runs.recovered', 1);
        }
      } catch (e) {
        log.error('Couldn’t sweep a run', { tenantId, runId, error: String(e) });
      }
    }
    lastSweep = clock.now();
    return fixed;
  }

  /* ------------------------------- workers ------------------------------- */

  const tenantCap =
    options.tenantConcurrency === undefined
      ? undefined
      : typeof options.tenantConcurrency === 'number'
        ? () => options.tenantConcurrency as number
        : options.tenantConcurrency;

  /** Which tenants a worker of `pool` — or of the shared pool — may serve. */
  function poolFilter(pool: string | undefined): DequeueOptions['tenants'] {
    const pools = options.pools ?? {};
    if (pool !== undefined && !Object.prototype.hasOwnProperty.call(pools, pool)) throw new RunStateError(`There is no worker pool “${pool}”`);
    const pinned = Object.values(pools).flat();
    const filter = pool !== undefined ? { only: pools[pool] } : pinned.length ? { except: pinned } : undefined;
    if (filter && !queue.tenantFilter) throw new RunStateError('This queue adapter can’t keep pinned tenants apart (QueueAdapter.tenantFilter)');
    return filter;
  }

  /** Processes due jobs until none is left. For tests, scripts and the editor's dry runs. */
  async function drain(o: { maxJobs?: number; schedules?: boolean; pool?: string } = {}): Promise<number> {
    let done = 0;
    const max = o.maxJobs ?? 10_000;
    const tenants = poolFilter(o.pool);
    for (;;) {
      if (o.schedules) await runSchedules();
      const jobs = await queue.dequeue({ limit: 1, leaseMs: 60_000, tenantCap, ...(tenants ? { tenants } : {}) });
      if (!jobs.length) return done;
      await processJob(jobs[0]);
      if (++done >= max) return done;
    }
  }

  /**
   * Reports the levels a dashboard watches through `metrics.gauge`:
   * queue depth, open runs by status when the storage counts them, and each
   * tenant's lag — how long its oldest due job has waited — when the queue
   * reports it (the `limit` tenants with the most).
   */
  async function observe(o: { limit?: number } = {}): Promise<void> {
    const gauge = options.metrics?.gauge?.bind(options.metrics);
    if (!gauge) return;
    const q = await queue.stats();
    gauge('kw.queue.due', q.due);
    gauge('kw.queue.delayed', q.delayed);
    gauge('kw.queue.leased', q.leased);
    gauge('kw.queue.expired', q.expiredLeases);
    gauge('kw.queue.oldest_due_ms', q.oldestDueMs ?? 0);
    for (const [status, n] of Object.entries((await storage.openRuns?.()) ?? {})) gauge('kw.runs.open', n, { status });
    for (const t of (await queue.tenantLag?.(o.limit ?? 20)) ?? []) {
      gauge('kw.queue.tenant_lag_ms', t.oldestDueMs, { tenant: t.tenantId });
      gauge('kw.queue.tenant_due', t.due, { tenant: t.tenantId });
    }
  }

  /**
   * Clears out what has stopped mattering: expired throttle,
   * debounce and claim counters, and blobs of finished runs that the run no
   * longer refers to. Batches of `batch` (500) until nothing is left, or
   * `maxBatches`. `work()` calls it every `pruneEveryMs` (an hour). Needs
   * `StorageAdapter.prune`; does nothing without it.
   */
  async function prune(o: { batch?: number; maxBatches?: number } = {}): Promise<{ counters: number; claims: number; blobs: number }> {
    const total = { counters: 0, claims: 0, blobs: 0 };
    if (!storage.prune) return total;
    const batch = o.batch ?? 500;
    for (let i = 0; i < (o.maxBatches ?? 20); i++) {
      const r = await storage.prune({ now: nowIso(), limit: batch });
      total.counters += r.counters;
      total.claims += r.claims;
      total.blobs += r.blobs;
      if (r.counters < batch && r.claims < batch && r.blobs < batch) break;
    }
    return total;
  }

  /**
   * Retention: deletes finished runs queued more than
   * `olderThan` ago — a duration in ms, or a date — with their events,
   * tokens and blobs, for one tenant or every tenant, in batches of `batch`
   * (500). Each tenant's deletion is audited as `runs.deleted`. Returns how
   * many it deleted. Unfinished runs are never touched.
   *
   * Retention per tenant, for example by plan: `olderThan` as a
   * function of the tenant ID, in ms (null keeps everything), with the
   * tenants in `tenantId`.
   */
  async function pruneRuns(o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor }): Promise<number> {
    if (typeof o.olderThan === 'function' || Array.isArray(o.tenantId)) {
      const tenants = typeof o.tenantId === 'string' ? [o.tenantId] : o.tenantId;
      if (!tenants) throw new RunStateError('Retention per tenant needs the tenants, in tenantId');
      let n = 0;
      for (const tenantId of tenants) {
        const keep = typeof o.olderThan === 'function' ? o.olderThan(tenantId) : o.olderThan;
        if (keep != null) n += await pruneRuns({ ...o, olderThan: keep, tenantId });
      }
      return n;
    }
    const tenantId = o.tenantId as string | undefined;
    const before = typeof o.olderThan === 'number' ? new Date(clock.now() - o.olderThan) : new Date(o.olderThan);
    if (Number.isNaN(before.getTime())) throw new RunStateError('olderThan must be a duration in ms or a date');
    const batch = o.batch ?? 500;
    const per: Record<string, number> = {};
    if (storage.pruneRuns) {
      for (;;) {
        const r = await storage.pruneRuns({ before: before.toISOString(), ...(tenantId ? { tenantId } : {}), limit: batch });
        const n = Object.values(r).reduce((a, b) => a + b, 0);
        for (const [t, c] of Object.entries(r)) per[t] = (per[t] ?? 0) + c;
        if (n < batch) break;
      }
    } else {
      if (!tenantId) throw new RunStateError('This storage adapter can only prune one tenant at a time (StorageAdapter.pruneRuns)');
      per[tenantId] = await storage.deleteRuns(tenantId, { status: [...FINAL_STATUSES], to: before.toISOString() });
    }
    for (const [tenantId, count] of Object.entries(per)) if (count) await audit(tenantId, o.by ?? { type: 'system', id: 'retention' }, 'runs.deleted', { type: 'tenant', id: tenantId }, { olderThan: before.toISOString(), count });
    return Object.values(per).reduce((a, b) => a + b, 0);
  }

  /** Stops a job's step and leaves its job to whoever leases it next. */
  function lose(jobId: string): void {
    const w = works.get(jobId);
    if (!w || w.lost) return;
    w.lost = true;
    w.controller?.abort();
  }

  /**
   * Runs a worker: leases jobs up to `concurrency`, keeps the leases
   * alive while steps run — stopping a step whose lease was lost —
   * fires schedules, sweeps for runs that lost their job when the adapters
   * can, and on `stop()` finishes or releases what it holds.
   */
  function work(o: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string } = {}) {
    const tenants = poolFilter(o.pool);
    const concurrency = o.concurrency ?? 10;
    const pollMs = o.pollMs ?? 500;
    const leaseMs = o.leaseMs ?? 60_000;
    const sweepEveryMs = o.sweepEveryMs ?? 60_000;
    const sweeps = !!storage.stuckRuns && !!queue.jobsFor && sweepEveryMs > 0;
    const inflight = new Map<string, LeasedJob>();
    const running = new Set<Promise<void>>();
    let stopping = false;
    let lastSchedules = 0;
    let lastSweep = clock.now();
    let lastMetrics = 0;
    let lastPrune = Date.now();
    const pruneEveryMs = o.pruneEveryMs ?? 3_600_000;
    const metricsEveryMs = o.metricsEveryMs ?? 15_000;
    let wakeLoop: (() => void) | null = null;
    const me = Symbol('worker');
    loops.set(me, { at: Date.now(), pollMs });
    const heartbeat = setInterval(() => {
      for (const j of inflight.values()) {
        // A run cancelled, or ended, elsewhere stops its step here too (G-30).
        storage.getRun(j.tenantId, j.runId).then(
          (s) => {
            if (inflight.has(j.id) && (!s || FINAL_STATUSES.includes(s.run.status))) {
              lose(j.id);
              queue.ack(j).catch(() => undefined);
            }
          },
          () => undefined
        );
        queue.extend(j, leaseMs).then(
          (ok) => {
            if (ok || !inflight.has(j.id)) return;
            log.warn('A job’s lease was lost; its step stops', { runId: j.runId });
            lose(j.id);
          },
          (err) => log.warn('A lease couldn’t be extended', { runId: j.runId, error: String(err) })
        );
      }
    }, Math.max(1000, leaseMs / 3));
    const loop = (async () => {
      while (!stopping) {
        loops.set(me, { at: Date.now(), pollMs });
        try {
          if (clock.now() - lastSchedules > (o.scheduleEveryMs ?? 10_000)) {
            lastSchedules = clock.now();
            await runSchedules();
          }
          if (sweeps && clock.now() - lastSweep > sweepEveryMs) {
            lastSweep = clock.now();
            await sweep();
          }
          if (storage.prune && pruneEveryMs > 0 && Date.now() - lastPrune > pruneEveryMs) {
            lastPrune = Date.now();
            await prune();
          }
          if (options.metrics?.gauge && metricsEveryMs > 0 && Date.now() - lastMetrics > metricsEveryMs) {
            lastMetrics = Date.now();
            await observe();
          }
          const room = concurrency - inflight.size;
          const jobs = room > 0 ? await queue.dequeue({ limit: room, leaseMs, tenantCap, ...(tenants ? { tenants } : {}) }) : [];
          for (const j of jobs) {
            inflight.set(j.id, j);
            const p: Promise<void> = processJob(j).finally(() => {
              inflight.delete(j.id);
              running.delete(p);
              wakeLoop?.();
            });
            running.add(p);
          }
          if (!jobs.length || inflight.size >= concurrency) {
            await new Promise<void>((r) => {
              wakeLoop = r;
              setTimeout(r, pollMs);
            });
            wakeLoop = null;
          }
        } catch (err) {
          log.error('The worker loop hit an error', { error: String(err) });
          await new Promise((r) => setTimeout(r, pollMs));
        }
      }
    })();
    return {
      /**
       * Stops taking jobs and waits up to `deadlineMs` (default 30 s) for the
       * ones in flight. Past it, their steps are stopped and their
       * jobs given back, so another worker takes them at once rather than
       * when the leases run out.
       */
      async stop(so: { deadlineMs?: number } = {}) {
        stopping = true;
        wakeLoop?.();
        await loop;
        const until = Date.now() + (so.deadlineMs ?? 30_000);
        while (inflight.size && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
        for (const j of [...inflight.values()]) {
          lose(j.id);
          await queue.release(j).catch((err: unknown) => log.warn('A job couldn’t be given back', { runId: j.runId, error: String(err) }));
        }
        // A step that ignores its abort signal can't hold up the stop for long.
        await Promise.race([Promise.allSettled([...running]), new Promise((r) => setTimeout(r, 1000))]);
        clearInterval(heartbeat);
        loops.delete(me);
      },
      get inflight() {
        return inflight.size;
      },
    };
  }

  /* ------------------------------- queries ------------------------------- */

  const get = async (tenantId: string, runId: string) => (await storage.getRun(tenantId, runId))?.run ?? null;
  const list = (tenantId: string, filter: RunFilter = {}, page: { cursor?: string; limit?: number } = {}) =>
    storage.listRuns(tenantId, filter, { cursor: page.cursor, limit: Math.min(page.limit ?? 50, 200) });
  const events = (tenantId: string, runId: string) => storage.listEvents(tenantId, runId);

  /** Runs counted once each, however many steps or retries. */
  /**
   * A tenant's metered runs, queued in `from`–`to`: each production
   * run once, however many steps, retries or loop passes it took. Test runs,
   * and replays and re-runs of earlier runs, are counted apart and never
   * metered, as decided.
   */
  async function usage(tenantId: string, o: { from?: string; to?: string } = {}) {
    return {
      production: await storage.countRuns(tenantId, { ...o, mode: 'production', replays: false }),
      test: await storage.countRuns(tenantId, { ...o, mode: 'test' }),
      replays: (await storage.countRuns(tenantId, { ...o, mode: 'production' })) - (await storage.countRuns(tenantId, { ...o, mode: 'production', replays: false })),
    };
  }

  /** A problem `health()` reports that doesn't stop jobs being worked, but leaves runs at risk. */
  type HealthWarning = { code: 'sweep.stale' | 'sweep.unsupported'; message: string };

  /**
   * The queue's health: `ok` while no lease has expired and no due
   * job has waited a minute. `warnings` says when runs that lose their job
   * would stay stuck: no `sweep()` for 15 minutes on adapters that
   * support it — a host driving the runtime with `drain()` must call it
   * itself — or adapters with neither an outbox nor sweeping.
   */
  async function health() {
    const q = await queue.stats();
    const warnings: HealthWarning[] = [];
    const quiet = clock.now() - (lastSweep ?? bornAt);
    if (storage.stuckRuns && queue.jobsFor) {
      if (quiet > 15 * 60_000) warnings.push({ code: 'sweep.stale', message: `No sweep has run for ${Math.round(quiet / 60_000)} minutes: call runtime.sweep() (work() does), or a run that lost its job stays stuck` });
    } else if (!outbox) warnings.push({ code: 'sweep.unsupported', message: 'These adapters have no outbox and can’t be swept: a run that loses its job stays stuck' });
    return { ok: q.expiredLeases === 0 && (q.oldestDueMs ?? 0) < 60_000, queue: q, warnings };
  }

  /**
   * Whether this process is alive: every worker loop `work()` started
   * has gone round in the last minute (plus its poll interval). A loop stuck
   * on a hung call, or an event loop blocked, makes it false: restart the
   * process. Reads nothing from the adapters.
   */
  function liveness(): { ok: boolean; workers: number; stalledMs: number } {
    const now = Date.now();
    let stalledMs = 0;
    for (const l of loops.values()) stalledMs = Math.max(stalledMs, now - l.at - l.pollMs);
    return { ok: stalledMs < 60_000, workers: loops.size, stalledMs: Math.max(0, stalledMs) };
  }

  /**
   * Whether this process can do work now: the storage and the queue
   * each answer within `timeoutMs` (default 2 s). Take it out of a load
   * balancer while it is false; don't restart it for that.
   */
  async function readiness(o: { timeoutMs?: number } = {}): Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string }> }> {
    const within = async (call: () => Promise<unknown>) => {
      const started = Date.now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([call(), new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`No answer within ${o.timeoutMs ?? 2000} ms`)), o.timeoutMs ?? 2000)))]);
        return { ok: true, ms: Date.now() - started };
      } catch (e) {
        return { ok: false, ms: Date.now() - started, error: e instanceof Error ? e.message : String(e) };
      } finally {
        clearTimeout(timer);
      }
    };
    const [storageCheck, queueCheck] = await Promise.all([within(() => storage.getRun('\u0000readiness', '\u0000readiness')), within(() => queue.stats())]);
    return { ok: storageCheck.ok && queueCheck.ok, checks: { storage: storageCheck, queue: queueCheck } };
  }

  /**
   * Runs a test to the end without a worker, waiting for nothing: for the
   * editor's dry runs and for tests.
   */
  async function test(definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener }): Promise<RunRecord> {
    // Only this run's events reach onEvent, never another run's or tenant's: a host
    // streams them to a browser. Events published before the run has an ID wait.
    let runId: string | null = null;
    const early: RunEvent[] = [];
    const off = o.onEvent
      ? on('*', (e) => {
          if (runId === null) early.push(e);
          else if (e.runId === runId) o.onEvent!(e);
        })
      : null;
    try {
      const run = await start(definition, input, { ...o, mode: 'test', testMode: o.testMode ?? 'dry' });
      runId = run.id;
      for (const e of early) if (e.runId === runId) o.onEvent!(e);
      return await drive(o.tenantId, run);
    } finally {
      off?.();
    }
  }

  /**
   * Advances a test run itself rather than draining the shared queue, so a
   * test never runs other tenants' jobs, until it ends, waits or pauses. The
   * jobs it left queued find the run done.
   */
  async function drive(tenantId: string, run: RunRecord): Promise<RunRecord> {
    for (let i = 0; i < 10_000; i++) {
      const s = await storage.getRun(tenantId, run.id);
      if (!s || FINAL_STATUSES.includes(s.run.status) || s.run.status === 'waiting' || s.run.status === 'paused') {
        await new Promise((res) => setTimeout(res, 0));
        return s ? s.run : run;
      }
      await advance(s);
    }
    return (await get(tenantId, run.id))!;
  }

  /**
   * Before publishing: the steps that unfinished runs of the
   * workflow are waiting or paused at, which `definition` removes or changes,
   * with how many runs wait at each and on which versions. Those runs stay on
   * their own version unless migrated.
   */
  async function inFlight(tenantId: string, workflowId: string, input: unknown): Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null> }>> {
    const next = new Map(migrate(input, registry).definition.nodes.map((n) => [n.id, n]));
    const defs = new Map<string, Map<string, WorkflowNode> | null>();
    const found = new Map<string, { change: 'removed' | 'changed'; runs: number; versions: Set<number | null> }>();
    let cursor: string | undefined;
    do {
      const page = await storage.listRuns(tenantId, { workflowId, status: ['waiting', 'paused'] }, { cursor, limit: 200 });
      for (const run of page.items) {
        let at = pendingWaits(run).map((w) => w.nodeId);
        if (!at.length && run.status === 'paused') {
          const s = await storage.getRun(tenantId, run.id);
          at = [s?.state.next?.nodeId, ...(s?.state.branches ?? []).map((b) => b.next?.nodeId)].filter((x): x is string => !!x);
        }
        if (!defs.has(run.definitionHash)) {
          const d = await storage.getDefinition(tenantId, run.definitionHash);
          defs.set(run.definitionHash, d ? new Map(migrate(d, registry).definition.nodes.map((n) => [n.id, n])) : null);
        }
        const own = defs.get(run.definitionHash);
        for (const id of new Set(at)) {
          const was = own?.get(id);
          const now = next.get(id);
          const change = !now ? 'removed' : was && valueChanges(stepFields(was), stepFields(now)).length ? 'changed' : null;
          if (!change) continue;
          const f = found.get(id) ?? { change, runs: 0, versions: new Set() };
          f.runs++;
          f.versions.add(run.version);
          found.set(id, f);
        }
      }
      cursor = page.cursor;
    } while (cursor);
    return [...found].map(([nodeId, f]) => ({ nodeId, change: f.change, runs: f.runs, versions: [...f.versions] })).sort((x, y) => y.runs - x.runs || x.nodeId.localeCompare(y.nodeId));
  }

  /**
   * Runs a definition's saved test cases — or the ones given — as
   * test runs, dry unless asked, and checks each against what it expects.
   * Publishing can require every one to pass.
   */
  async function runTestCases(definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[] }): Promise<TestCaseResult[]> {
    const { definition: def } = migrate(definition, registry);
    const out: TestCaseResult[] = [];
    for (const tc of o.cases ?? def.tests ?? []) {
      try {
        const run = await test(def, tc.input, { tenantId: o.tenantId, testMode: o.testMode ?? 'dry', outcomes: tc.outcomes, pins: tc.pins });
        out.push(checkTestCase(tc, run));
      } catch (e) {
        out.push({ id: tc.id, name: tc.name, pass: false, failures: [e instanceof Error ? e.message : String(e)] });
      }
    }
    return out;
  }

  /**
   * Continues a test run paused at a breakpoint — the step it paused
   * before runs, then on to the next breakpoint or the end — or, with
   * `stop`, cancels it. Returns the run where it stopped.
   */
  async function continueTest(tenantId: string, runId: string, o: { stop?: boolean; onEvent?: EventListener } = {}): Promise<RunRecord> {
    const current = await mustGet(tenantId, runId);
    if (current.run.mode !== 'test') throw new RunStateError('Only a test run continues from a breakpoint');
    if (o.stop) return cancel(tenantId, runId, { type: 'system', id: 'breakpoint' });
    const off = o.onEvent ? on('*', (e) => e.runId === runId && o.onEvent!(e)) : null;
    try {
      return await drive(tenantId, await resume(tenantId, runId, { type: 'system', id: 'breakpoint' }));
    } finally {
      off?.();
    }
  }

  /**
   * A webhook handler on this runtime's own storage, credentials and clock,
   * so a host needs no second set of adapters to answer its webhooks. The options are `createWebhookHandler`'s, without what the
   * runtime already has; credentials given here replace the runtime's.
   */
  function webhooks(o: Omit<WebhookHandlerOptions, 'runtime' | 'storage'> = {}): (req: WebhookRequest) => Promise<WebhookResponse> {
    return createWebhookHandler({ credentials: options.credentials, clock, ...o, runtime: { startDetailed, inbound }, storage });
  }

  return {
    start: (definition: unknown, input: unknown, o: StartOptions) => start(definition, input, o),
    startDetailed: (definition: unknown, input: unknown, o: StartOptions) => startDetailed(definition, input, o),
    test,
    continueTest,
    runTestCases,
    inFlight,
    get,
    list,
    events,
    cancel,
    pause,
    resume,
    resumeHeld,
    retry,
    replay,
    rerun,
    migrateRuns,
    resumeWait,
    decide,
    skip,
    exportRun,
    emit,
    activate,
    deactivate,
    runSchedules,
    sweep,
    prune,
    pruneRuns,
    observe,
    drain,
    work,
    usage,
    health,
    liveness,
    readiness,
    inbound,
    webhooks,
    deleteRuns,
    eraseSubject,
    exportTenant,
    deleteTenant,
    on,
    registry,
  };
}

function authSecrets(conn: Connection): string[] {
  const a = conn.auth;
  if (a.kind === 'bearer') return [a.token];
  if (a.kind === 'apiKey') return [a.value];
  if (a.kind === 'basic') return [a.password, btoa(`${a.username}:${a.password}`)];
  return [a.accessToken];
}

async function withTimeout<T>(promise: Promise<T>, ms: number, controller: AbortController): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`The step took longer than ${Math.round(ms / 1000)} s`);
          err.name = 'AbortError';
          // Reject first: aborting makes the handler reject too, and the timeout must win.
          reject(err);
          controller.abort();
        }, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
