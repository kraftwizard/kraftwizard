/**
 * In-process adapters: storage and a queue in memory, for
 * development, tests and the editor's dry runs. They pass the same
 * conformance suite as the Postgres adapters, but nothing survives a restart.
 */
import { FINAL_STATUSES, PRIORITY_PLACES } from './types';
import { pendingWaits } from './branches';
import type {
  Activation,
  CreateRunHook,
  DequeueOptions,
  Job,
  LeasedJob,
  OutboxWrite,
  Page,
  QueueAdapter,
  RunEvent,
  RunFilter,
  RunRecord,
  RunState,
  ScheduleRecord,
  StorageAdapter,
  StoredRun,
  TenantData,
  WaitRecord,
} from './types';
import type { WorkflowDefinition } from '../format/types';

const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
let seq = 0;
const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(++seq).toString(36).padStart(4, '0')}${Math.random().toString(36).slice(2, 6)}`;

/** The time source the runtime and adapters read, so tests can control it. */
export interface Clock {
  now(): number;
}
/** The real clock: `Date.now()`. */
export const systemClock: Clock = { now: () => Date.now() };

/** Whether a run matches a filter. Shared with other adapters' tests. */
export function matchesFilter(run: RunRecord, f: RunFilter): boolean {
  if (f.workflowId && run.workflowId !== f.workflowId) return false;
  if (f.status && !(Array.isArray(f.status) ? f.status : [f.status]).includes(run.status)) return false;
  if (f.mode && run.mode !== f.mode) return false;
  if (f.version !== undefined && run.version !== f.version) return false;
  if (f.trigger && run.trigger.type !== f.trigger) return false;
  if (f.from && run.queuedAt < f.from) return false;
  if (f.to && run.queuedAt > f.to) return false;
  if (f.ids && !f.ids.includes(run.id)) return false;
  if (f.subject !== undefined && !run.subjects?.includes(f.subject)) return false;
  if (f.replays === false && (run.replayOf || run.rerunOf)) return false;
  return true;
}

/** The earliest time a run's pending waits end on their own, in ms; null with none. */
export function waitsDueAt(run: RunRecord): number | null {
  if (FINAL_STATUSES.includes(run.status)) return null;
  const times = pendingWaits(run).map((w) => Date.parse(w.resumeAt ?? w.deadline ?? '')).filter((t) => !Number.isNaN(t));
  return times.length ? Math.min(...times) : null;
}

/** Whether a run may have lost its job: queued or running, quiet since `before`, or with a wait that ended before it. */
function stuck(run: RunRecord, savedAt: number, before: number): boolean {
  if ((run.status === 'queued' || run.status === 'running') && savedAt < before) return true;
  const due = waitsDueAt(run);
  return due !== null && due < before;
}

/**
 * An in-memory {@link StorageAdapter}, for tests, examples and single-process
 * prototypes. Everything is lost when the process exits.
 */
export class MemoryStorage implements StorageAdapter {
  private definitions = new Map<string, WorkflowDefinition>();
  private runs = new Map<string, { run: RunRecord; state: RunState; rev: number; savedAt: number }>();
  private events = new Map<string, RunEvent[]>();
  private blobs = new Map<string, string>();
  private activations = new Map<string, Activation>();
  private schedules = new Map<string, ScheduleRecord>();
  private claims = new Map<string, number>();
  private order: string[] = [];

  /**
   * With `outbox`, saves queue their jobs on that queue in the same step
   *. With `onCreateRun`, a host's own write goes with each run
   * created: when it throws, the run is taken back and its jobs aren't queued.
   */
  constructor(
    private readonly clock: Clock = systemClock,
    options: { outbox?: MemoryQueue; onCreateRun?: CreateRunHook } = {}
  ) {
    this.outbox = options.outbox;
    this.onCreateRun = options.onCreateRun;
  }

  private readonly onCreateRun?: CreateRunHook;

  /** The queue this storage writes jobs into with each save. */
  readonly outbox?: MemoryQueue;

  private key = (tenantId: string, id: string) => `${tenantId}\u0000${id}`;

  /** Queues a save's jobs and acks the job it records, with no await in between. */
  private write(jobs?: OutboxWrite): void {
    if (!jobs || !this.outbox) return;
    if (jobs.ack) this.outbox.ackNow(jobs.ack);
    for (const j of jobs.enqueue) this.outbox.add(j.job, j.runAt);
  }

  async putDefinition(tenantId: string, hash: string, definition: WorkflowDefinition): Promise<void> {
    if (!this.definitions.has(this.key(tenantId, hash))) this.definitions.set(this.key(tenantId, hash), clone(definition));
  }
  async getDefinition(tenantId: string, hash: string): Promise<WorkflowDefinition | null> {
    return clone(this.definitions.get(this.key(tenantId, hash)) ?? null);
  }

  async createRun(run: RunRecord, state: RunState, events: RunEvent[], dedupeMs: number, jobs?: OutboxWrite): Promise<{ run: RunRecord; created: boolean }> {
    if (run.idempotencyKey) {
      const since = new Date(this.clock.now() - dedupeMs).toISOString();
      for (const id of this.order) {
        const r = this.runs.get(id)!.run;
        if (r.tenantId === run.tenantId && r.idempotencyKey === run.idempotencyKey && r.workflowId === run.workflowId && r.queuedAt >= since) {
          return { run: clone(r), created: false };
        }
      }
    }
    const k = this.key(run.tenantId, run.id);
    if (this.runs.has(k)) throw new Error(`Run ${run.id} already exists`);
    this.runs.set(k, { run: clone(run), state: clone(state), rev: 1, savedAt: this.clock.now() });
    this.order.unshift(k);
    this.events.set(k, clone(events));
    if (this.onCreateRun) {
      // Stored first, so a second delivery with the key finds it while the host's write runs; taken back if that fails.
      try {
        await this.onCreateRun({ run: clone(run), events: clone(events) }, undefined);
      } catch (e) {
        this.runs.delete(k);
        this.events.delete(k);
        this.order.splice(this.order.indexOf(k), 1);
        throw e;
      }
    }
    this.write(jobs);
    return { run: clone(run), created: true };
  }

  async getRun(tenantId: string, runId: string): Promise<StoredRun | null> {
    const s = this.runs.get(this.key(tenantId, runId));
    return s ? { run: clone(s.run), state: clone(s.state), rev: s.rev } : null;
  }

  async saveRun(stored: StoredRun, events: RunEvent[], jobs?: OutboxWrite): Promise<boolean> {
    const k = this.key(stored.run.tenantId, stored.run.id);
    const current = this.runs.get(k);
    if (!current || current.rev !== stored.rev) return false;
    this.runs.set(k, { run: clone(stored.run), state: clone(stored.state), rev: stored.rev + 1, savedAt: this.clock.now() });
    this.events.get(k)!.push(...clone(events));
    this.write(jobs);
    return true;
  }

  async prune(o: { now: string; limit: number }): Promise<{ counters: number; claims: number; blobs: number }> {
    const now = Date.parse(o.now);
    let counters = 0;
    let claims = 0;
    let blobs = 0;
    for (const [k, c] of [...this.counters]) if (c.until <= now && counters < o.limit && this.counters.delete(k)) counters++;
    for (const [k, until] of [...this.claims]) if (until <= now && claims < o.limit && this.claims.delete(k)) claims++;
    for (const k of [...this.blobs.keys()]) {
      if (blobs >= o.limit) break;
      const [tenantId, ref] = [k.slice(0, k.indexOf('\u0000')), k.slice(k.indexOf('\u0000') + 1)];
      const owner = this.runs.get(this.key(tenantId, ref.split('/')[0]));
      if (owner && FINAL_STATUSES.includes(owner.run.status) && !JSON.stringify([owner.run, owner.state]).includes(ref)) {
        this.blobs.delete(k);
        blobs++;
      }
    }
    return { counters, claims, blobs };
  }

  async pruneRuns(o: { before: string; tenantId?: string; limit: number }): Promise<Record<string, number>> {
    const out: Record<string, number> = {};
    let n = 0;
    for (const k of [...this.order].reverse()) {
      if (n >= o.limit) break;
      const { run } = this.runs.get(k)!;
      if ((o.tenantId && run.tenantId !== o.tenantId) || !FINAL_STATUSES.includes(run.status) || run.queuedAt >= o.before) continue;
      this.runs.delete(k);
      this.events.delete(k);
      this.order = this.order.filter((x) => x !== k);
      for (const b of [...this.blobs.keys()]) if (b.startsWith(`${run.tenantId}\u0000${run.id}/`)) this.blobs.delete(b);
      out[run.tenantId] = (out[run.tenantId] ?? 0) + 1;
      n++;
    }
    return out;
  }

  async openRuns(): Promise<Partial<Record<'queued' | 'running' | 'waiting' | 'paused', number>>> {
    const out: Partial<Record<'queued' | 'running' | 'waiting' | 'paused', number>> = {};
    for (const { run } of this.runs.values()) if (run.status === 'queued' || run.status === 'running' || run.status === 'waiting' || run.status === 'paused') out[run.status] = (out[run.status] ?? 0) + 1;
    return out;
  }

  async stuckRuns(o: { quietBefore: string; limit: number }): Promise<Array<{ tenantId: string; runId: string }>> {
    const before = Date.parse(o.quietBefore);
    const out: Array<{ tenantId: string; runId: string }> = [];
    for (const { run, savedAt } of this.runs.values()) {
      if (out.length >= o.limit) break;
      if (stuck(run, savedAt, before)) out.push({ tenantId: run.tenantId, runId: run.id });
    }
    return out;
  }

  async listRuns(tenantId: string, filter: RunFilter, page: { cursor?: string; limit: number }): Promise<Page<RunRecord>> {
    const all = this.order.map((k) => this.runs.get(k)!.run).filter((r) => r.tenantId === tenantId && matchesFilter(r, filter));
    const start = page.cursor ? Number(page.cursor) : 0;
    const items = all.slice(start, start + page.limit).map(clone);
    return { items, cursor: start + page.limit < all.length ? String(start + page.limit) : undefined };
  }

  async countRuns(tenantId: string, filter: RunFilter): Promise<number> {
    let n = 0;
    for (const { run } of this.runs.values()) if (run.tenantId === tenantId && matchesFilter(run, filter)) n++;
    return n;
  }

  async listEvents(tenantId: string, runId: string): Promise<RunEvent[]> {
    return clone(this.events.get(this.key(tenantId, runId)) ?? []);
  }

  /** Finds waits in `run.waits` too, so parallel branches can wait at once. */
  readonly multipleWaits = true;

  async findEventWaits(tenantId: string, eventType: string, payload?: Record<string, unknown>): Promise<Array<{ runId: string; wait: WaitRecord }>> {
    const out: Array<{ runId: string; wait: WaitRecord }> = [];
    for (const { run } of this.runs.values()) {
      if (run.tenantId !== tenantId || FINAL_STATUSES.includes(run.status)) continue;
      for (const w of pendingWaits(run)) {
        if (w.kind !== 'event' || w.event?.type !== eventType) continue;
        if (payload && String(payload[w.event.matchKey]) !== w.event.matchValue) continue;
        out.push({ runId: run.id, wait: clone(w) });
      }
    }
    return out;
  }

  async findTokenWait(tokenHash: string): Promise<{ tenantId: string; runId: string } | null> {
    for (const { run } of this.runs.values()) {
      if (pendingWaits(run).some((w) => w.tokenHashes?.includes(tokenHash))) return { tenantId: run.tenantId, runId: run.id };
    }
    return null;
  }

  async deleteRuns(tenantId: string, filter: RunFilter): Promise<number> {
    let n = 0;
    for (const [k, { run }] of [...this.runs]) {
      if (run.tenantId !== tenantId || !matchesFilter(run, filter)) continue;
      // Unfinished runs are only deleted when the filter names their status (OBS-07).
      if (!filter.status && !FINAL_STATUSES.includes(run.status)) continue;
      this.runs.delete(k);
      this.events.delete(k);
      this.order = this.order.filter((x) => x !== k);
      for (const b of [...this.blobs.keys()]) if (b.startsWith(`${tenantId}\u0000${run.id}/`)) this.blobs.delete(b);
      n++;
    }
    return n;
  }

  async exportTenant(tenantId: string): Promise<TenantData> {
    const mine = <T>(m: Map<string, T>) => [...m.entries()].filter(([k]) => k.startsWith(`${tenantId}\u0000`));
    return {
      definitions: mine(this.definitions).map(([k, definition]) => ({ hash: k.slice(tenantId.length + 1), definition: clone(definition) })),
      activations: mine(this.activations).map(([, a]) => clone(a)),
      schedules: mine(this.schedules).map(([, x]) => clone(x)),
      runs: this.order
        .filter((k) => k.startsWith(`${tenantId}\u0000`) && this.runs.has(k))
        .map((k) => {
          const { run, state } = this.runs.get(k)!;
          const blobs = Object.fromEntries(mine(this.blobs).filter(([b]) => b.startsWith(`${tenantId}\u0000${run.id}/`)).map(([b, data]) => [b.slice(tenantId.length + 1), data]));
          return { run: clone(run), state: clone(state), events: clone(this.events.get(k) ?? []), blobs };
        }),
    };
  }

  async deleteTenant(tenantId: string): Promise<void> {
    for (const m of [this.definitions, this.runs, this.events, this.blobs, this.activations, this.schedules] as Array<Map<string, unknown>>) {
      for (const k of [...m.keys()]) if (k.startsWith(`${tenantId}\u0000`)) m.delete(k);
    }
    for (const k of [...this.counters.keys()]) if (k.startsWith(`${tenantId}\u0001`)) this.counters.delete(k);
    this.order = this.order.filter((k) => !k.startsWith(`${tenantId}\u0000`));
  }

  async putBlob(tenantId: string, runId: string, data: string): Promise<string> {
    const ref = `${runId}/${newId('blob')}`;
    this.blobs.set(this.key(tenantId, ref), data);
    return ref;
  }
  async getBlob(tenantId: string, ref: string): Promise<string | null> {
    return this.blobs.get(this.key(tenantId, ref)) ?? null;
  }
  async deleteBlob(tenantId: string, ref: string): Promise<void> {
    this.blobs.delete(this.key(tenantId, ref));
  }

  async setActivation(a: Activation | { tenantId: string; workflowId: string; definitionHash: null }): Promise<void> {
    const k = this.key(a.tenantId, a.workflowId);
    if (a.definitionHash === null) this.activations.delete(k);
    else this.activations.set(k, clone(a as Activation));
  }
  async getActivation(tenantId: string, workflowId: string): Promise<Activation | null> {
    return clone(this.activations.get(this.key(tenantId, workflowId)) ?? null);
  }
  async findEventListeners(tenantId: string, eventType: string): Promise<Activation[]> {
    const out: Activation[] = [];
    for (const a of this.activations.values()) {
      if (a.tenantId !== tenantId) continue;
      const def = this.definitions.get(this.key(tenantId, a.definitionHash));
      const trigger = def?.nodes.find((n) => n.type === 'trigger.event');
      if (a.event === eventType || trigger?.settings?.event === eventType) out.push(clone(a));
    }
    return out;
  }

  async putSchedule(s: ScheduleRecord): Promise<void> {
    this.schedules.set(this.key(s.tenantId, s.workflowId), clone(s));
  }
  async deleteSchedule(tenantId: string, workflowId: string): Promise<void> {
    this.schedules.delete(this.key(tenantId, workflowId));
  }
  async dueSchedules(now: string, limit: number): Promise<ScheduleRecord[]> {
    return [...this.schedules.values()].filter((s) => s.nextAt <= now).sort((a, b) => a.nextAt.localeCompare(b.nextAt)).slice(0, limit).map(clone);
  }
  async advanceSchedule(tenantId: string, workflowId: string, fromNextAt: string, toNextAt: string): Promise<boolean> {
    const s = this.schedules.get(this.key(tenantId, workflowId));
    this.claimed.delete(this.key(tenantId, workflowId));
    if (!s || s.nextAt !== fromNextAt) return false;
    s.nextAt = toNextAt;
    return true;
  }

  private claimed = new Map<string, number>();

  async claimSchedules(now: string, limit: number, leaseMs: number): Promise<ScheduleRecord[]> {
    const t = this.clock.now();
    const out: ScheduleRecord[] = [];
    for (const s of [...this.schedules.values()].filter((x) => x.nextAt <= now).sort((a, b) => a.nextAt.localeCompare(b.nextAt))) {
      if (out.length >= limit) break;
      const k = this.key(s.tenantId, s.workflowId);
      if ((this.claimed.get(k) ?? 0) > t) continue;
      this.claimed.set(k, t + leaseMs);
      out.push(clone(s));
    }
    return out;
  }

  async claimOnce(key: string, ttlMs: number): Promise<boolean> {
    const now = this.clock.now();
    const until = this.claims.get(key);
    if (until !== undefined && until > now) return false;
    this.claims.set(key, now + ttlMs);
    return true;
  }

  async releaseClaim(key: string): Promise<void> {
    this.claims.delete(key);
  }

  private counters = new Map<string, { n: number; until: number }>();

  /** Counters for throttles and debounce. */
  async bump(key: string, by: number, ttlMs: number): Promise<number> {
    const now = this.clock.now();
    const c = this.counters.get(key);
    const n = (c && c.until > now ? c.n : 0) + by;
    this.counters.set(key, { n, until: Math.max(c && c.until > now ? c.until : 0, now + ttlMs) });
    return n;
  }
}

interface QueuedJob extends Job {
  runAt: number;
  /** Fair position, assigned at enqueue. */
  rank: number;
  seq: number;
  lease?: string;
  leaseUntil?: number;
  deliveries: number;
}

/**
 * A fair in-process queue. Each tenant's jobs get increasing ranks from the
 * point the tenant joined, so a tenant with 100,000 jobs queued and one with
 * 10 take turns rather than the small one waiting behind the backlog.
 */
export class MemoryQueue implements QueueAdapter {
  private jobs = new Map<string, QueuedJob>();
  private nextRank = new Map<string, number>();
  private floor = 0;
  private seq = 0;

  constructor(private readonly clock: Clock = systemClock) {}

  /** Honours `tenants` in dequeue. */
  readonly tenantFilter = true;

  async deleteTenant(tenantId: string): Promise<number> {
    let n = 0;
    for (const [id, j] of [...this.jobs]) if (j.tenantId === tenantId && this.jobs.delete(id)) n++;
    this.nextRank.delete(tenantId);
    return n;
  }

  async enqueue(job: Omit<Job, 'id'> & { id?: string }, runAt?: number): Promise<void> {
    this.add(job, runAt);
  }

  /** Adds a job at once: what `enqueue` does, and what a linked {@link MemoryStorage} does with a save's jobs. */
  add(job: Omit<Job, 'id'> & { id?: string }, runAt?: number): void {
    const id = job.id ?? newId('job');
    // A tenant rejoining after its queue drained starts at the current floor, not ahead of everyone.
    const rank = Math.max(this.nextRank.get(job.tenantId) ?? 0, this.floor);
    this.nextRank.set(job.tenantId, rank + 1);
    this.jobs.set(id, { ...job, id, runAt: runAt ?? this.clock.now(), rank, seq: ++this.seq, deliveries: 0 });
  }

  async dequeue(o: DequeueOptions): Promise<LeasedJob[]> {
    const now = this.clock.now();
    const leasedBy = new Map<string, number>();
    const leasedByWorkflow = new Map<string, number>();
    for (const j of this.jobs.values()) {
      if (j.lease && j.leaseUntil! > now) {
        leasedBy.set(j.tenantId, (leasedBy.get(j.tenantId) ?? 0) + 1);
        if (j.workflowKey) leasedByWorkflow.set(j.workflowKey, (leasedByWorkflow.get(j.workflowKey) ?? 0) + 1);
      }
    }
    const only = o.tenants?.only ? new Set(o.tenants.only) : null;
    const except = new Set(o.tenants?.except ?? []);
    const due = [...this.jobs.values()]
      .filter((j) => j.runAt <= now && (!j.lease || j.leaseUntil! <= now))
      // Dedicated workers (TEN-16).
      .filter((j) => (!only || only.has(j.tenantId)) && !except.has(j.tenantId))
      // Priority moves a job a bounded number of places in the fair line (RUN-35).
      .sort((a, b) => a.rank - (a.priority ?? 0) * PRIORITY_PLACES - (b.rank - (b.priority ?? 0) * PRIORITY_PLACES) || a.seq - b.seq);
    const out: LeasedJob[] = [];
    for (const j of due) {
      if (out.length >= o.limit) break;
      const cap = o.tenantCap?.(j.tenantId) ?? Infinity;
      if ((leasedBy.get(j.tenantId) ?? 0) >= cap) continue;
      if (j.workflowKey && j.workflowCap && (leasedByWorkflow.get(j.workflowKey) ?? 0) >= j.workflowCap) continue;
      j.lease = newId('lease');
      j.leaseUntil = now + o.leaseMs;
      j.deliveries++;
      leasedBy.set(j.tenantId, (leasedBy.get(j.tenantId) ?? 0) + 1);
      if (j.workflowKey) leasedByWorkflow.set(j.workflowKey, (leasedByWorkflow.get(j.workflowKey) ?? 0) + 1);
      this.floor = Math.max(this.floor, j.rank);
      out.push({ id: j.id, kind: j.kind, tenantId: j.tenantId, runId: j.runId, waitId: j.waitId, workflowKey: j.workflowKey, workflowCap: j.workflowCap, ...(j.priority ? { priority: j.priority } : {}), lease: j.lease, deliveries: j.deliveries });
    }
    return out;
  }

  async ack(job: LeasedJob): Promise<void> {
    this.ackNow(job);
  }

  /** Acks at once, for a linked {@link MemoryStorage}'s saves. */
  ackNow(job: LeasedJob): void {
    const j = this.jobs.get(job.id);
    if (j && j.lease === job.lease) this.jobs.delete(job.id);
  }

  async tenantLag(limit: number): Promise<Array<{ tenantId: string; due: number; oldestDueMs: number }>> {
    const now = this.clock.now();
    const by = new Map<string, { due: number; oldest: number }>();
    for (const j of this.jobs.values()) {
      if (j.runAt > now || (j.lease && j.leaseUntil! > now)) continue;
      const t = by.get(j.tenantId) ?? { due: 0, oldest: j.runAt };
      t.due++;
      t.oldest = Math.min(t.oldest, j.runAt);
      by.set(j.tenantId, t);
    }
    return [...by].map(([tenantId, t]) => ({ tenantId, due: t.due, oldestDueMs: now - t.oldest })).sort((a, b) => b.oldestDueMs - a.oldestDueMs).slice(0, limit);
  }

  async jobsFor(tenantId: string, runId: string): Promise<Array<Pick<Job, 'kind' | 'waitId'>>> {
    return [...this.jobs.values()].filter((j) => j.tenantId === tenantId && j.runId === runId).map((j) => ({ kind: j.kind, ...(j.waitId ? { waitId: j.waitId } : {}) }));
  }

  async release(job: LeasedJob, runAt?: number): Promise<void> {
    const j = this.jobs.get(job.id);
    if (!j || j.lease !== job.lease) return;
    j.lease = undefined;
    j.leaseUntil = undefined;
    j.runAt = runAt ?? this.clock.now();
  }

  async extend(job: LeasedJob, leaseMs: number): Promise<boolean> {
    const j = this.jobs.get(job.id);
    if (!j || j.lease !== job.lease || j.leaseUntil! <= this.clock.now()) return false;
    j.leaseUntil = this.clock.now() + leaseMs;
    return true;
  }

  async stats() {
    const now = this.clock.now();
    let due = 0;
    let delayed = 0;
    let leased = 0;
    let expiredLeases = 0;
    let oldest: number | null = null;
    for (const j of this.jobs.values()) {
      if (j.lease && j.leaseUntil! > now) leased++;
      else if (j.lease) expiredLeases++;
      if (!j.lease || j.leaseUntil! <= now) {
        if (j.runAt <= now) {
          due++;
          oldest = Math.min(oldest ?? Infinity, j.runAt);
        } else delayed++;
      }
    }
    return { due, delayed, leased, oldestDueMs: oldest === null ? null : now - oldest, expiredLeases };
  }

  /** The earliest time a job is due, for test helpers that advance a fake clock. */
  nextDueAt(): number | null {
    let min: number | null = null;
    for (const j of this.jobs.values()) {
      const at = j.lease ? j.leaseUntil! : j.runAt;
      min = min === null ? at : Math.min(min, at);
    }
    return min;
  }

  get size(): number {
    return this.jobs.size;
  }
}
