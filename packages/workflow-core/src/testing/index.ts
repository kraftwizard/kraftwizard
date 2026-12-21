/**
 * @kraftwizard/workflow-core/testing: an in-memory runtime, a fake
 * clock and fake credentials, so a workflow with a three-day delay and an
 * approval tests in milliseconds — plus the adapter conformance suite
 *.
 */
import { createRuntime, type ApprovalDelivery, type RuntimeOptions } from '../runtime/engine';
import type { GitAdapter } from '../format/environments';
import { MemoryQueue, MemoryStorage, type Clock } from '../runtime/memory';
import type { Connection, CredentialsAdapter } from '../runtime/types';

export { describeStorageConformance, describeQueueConformance, describeDurabilityConformance, describeCreateRunConformance } from './conformance';
export type { ConformanceTest, AdapterPair } from './conformance';

/** A clock you move by hand. */
export class FakeClock implements Clock {
  private t: number;
  constructor(start: Date | string | number = '2026-01-05T09:00:00Z') {
    this.t = new Date(start).getTime();
  }
  now(): number {
    return this.t;
  }
  /** Moves the clock forward by `ms`. */
  advance(ms: number): void {
    this.t += ms;
  }
  set(to: Date | string | number): void {
    this.t = new Date(to).getTime();
  }
}

/** Credentials from plain objects: `{ secrets: { tenantA: { KEY: 'x' } }, connections: { tenantA: [...] } }`. */
export function fakeCredentials(data: {
  secrets?: Record<string, Record<string, string>>;
  connections?: Record<string, Connection[]>;
  refresh?: (tenantId: string, connectionId: string) => Connection | Promise<Connection>;
}): CredentialsAdapter & { reauth: Array<{ tenantId: string; connectionId: string; reason: string }>; refreshes: number } {
  const reauth: Array<{ tenantId: string; connectionId: string; reason: string }> = [];
  const self = {
    reauth,
    refreshes: 0,
    async secret(tenantId: string, name: string) {
      return data.secrets?.[tenantId]?.[name];
    },
    async connection(tenantId: string, id: string) {
      return data.connections?.[tenantId]?.find((c) => c.id === id);
    },
    async needsReauth(tenantId: string, connectionId: string, reason: string) {
      reauth.push({ tenantId, connectionId, reason });
    },
    ...(data.refresh
      ? {
          async refresh(tenantId: string, connectionId: string) {
            self.refreshes++;
            const c = await data.refresh!(tenantId, connectionId);
            const list = (data.connections ??= {})[tenantId] ?? [];
            data.connections[tenantId] = [...list.filter((x) => x.id !== c.id), c];
            return c;
          },
        }
      : {}),
  };
  return self;
}

/**
 * Options for {@link createTestRuntime}: any runtime option, with a
 * {@link FakeClock} in place of the clock.
 */
export interface TestRuntimeOptions extends Partial<RuntimeOptions> {
  clock?: FakeClock;
}

/**
 * A runtime on in-memory adapters and a fake clock. `settle()` runs every
 * due job, then jumps the clock to the next delayed one, until nothing is
 * left within `horizonMs` — so waits and retries take no real time.
 */
export function createTestRuntime(o: TestRuntimeOptions = {}) {
  const clock = o.clock ?? new FakeClock();
  const queue = (o.queue as MemoryQueue | undefined) ?? new MemoryQueue(clock);
  // Built together, the two share an outbox, as the Postgres adapters do (G-02).
  const storage = (o.storage as MemoryStorage | undefined) ?? new MemoryStorage(clock, o.queue ? {} : { outbox: queue });
  // Approvals sent, with their tokens, as a deliverApproval hook would get them (G-17).
  const approvals: ApprovalDelivery[] = [];
  const runtime = createRuntime({
    ...o,
    storage,
    queue,
    clock,
    deliverApproval: async (d) => {
      approvals.push(d);
      await o.deliverApproval?.(d);
    },
  });
  return {
    runtime,
    clock,
    storage,
    queue,
    approvals,
    /** The latest token sent for a step's approval, to its one approver or to `approver`. */
    tokenFor(nodeId: string, approver?: string): string {
      for (let i = approvals.length - 1; i >= 0; i--) {
        const hit = approvals[i].nodeId === nodeId ? approvals[i].to.find((t) => !approver || t.approver === approver) : undefined;
        if (hit) return hit.token;
      }
      throw new Error(`No approval was sent for ${nodeId}${approver ? ` to ${approver}` : ''}`);
    },
    /** Runs due jobs; then, up to `horizonMs` ahead, moves the clock to each delayed job and runs it. */
    async settle(horizonMs = 31 * 86_400_000): Promise<void> {
      const end = clock.now() + horizonMs;
      for (let guard = 0; guard < 100_000; guard++) {
        await runtime.drain({ schedules: true });
        const next = queue instanceof MemoryQueue ? queue.nextDueAt() : null;
        if (next === null || next > end) return;
        if (next > clock.now()) clock.set(next);
      }
      throw new Error('settle() didn’t finish: a workflow keeps scheduling work');
    },
  };
}

/**
 * A Git repository in memory: the fake behind `GitAdapter`, for
 * tests and demos. `log` lists its commits, newest last.
 */
export function memoryGit(): GitAdapter & { log: Array<{ id: string; message: string; files: string[] }>; files: Map<string, string> } {
  const files = new Map<string, string>();
  const log: Array<{ id: string; message: string; files: string[] }> = [];
  return {
    files,
    log,
    async read(dir) {
      return [...files].filter(([p]) => p.startsWith(`${dir}/`)).map(([path, content]) => ({ path, content }));
    },
    async commit(changes, message) {
      for (const c of changes) {
        if (c.content === null) files.delete(c.path);
        else files.set(c.path, c.content);
      }
      const id = `c${(log.length + 1).toString().padStart(4, '0')}`;
      log.push({ id, message, files: changes.map((c) => c.path) });
      return { id };
    },
  };
}
