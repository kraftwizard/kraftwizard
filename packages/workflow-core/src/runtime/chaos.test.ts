/**
 * The chaos test (RUN-04, the "no lost runs" exit): workers die at random
 * points — before or after any storage or queue call returns, and in the
 * middle of a step — and the adapters fail now and then, across many runs:
 * 2,000 on every pull request (about 6 s), 10,000 nightly (`npm run
 * chaos:nightly`, about 30 s). Every run must end, succeeded or failed as its
 * workflow says; none is lost; and no step whose result was saved runs again.
 *
 * A dead worker is one whose every later call throws, so nothing it did after
 * dying reaches the adapters, as with a killed process; its leases run out
 * and other workers take its jobs. The adapters are the in-memory ones, with
 * the shared outbox the Postgres ones have (G-02).
 *
 * A failure names its seed; replay it with the same seed and number of runs:
 *
 *   KW_CHAOS_RUNS=10000 KW_CHAOS_SEED=7 npx vitest run src/runtime/chaos.test.ts
 */
import { describe, expect, it } from 'vitest';
import { createRuntime } from './engine';
import { MemoryQueue, MemoryStorage } from './memory';
import { FatalError, RetryableError } from './errors';
import { FakeClock } from '../testing';
import { createStepRegistry } from '../steps/registry';
import { FINAL_STATUSES, type StorageAdapter } from './types';
import type { WorkflowDefinition, WorkflowNode } from '../format/types';
import type { StepManifest } from '../steps/types';

const RUNS = Number(process.env.KW_CHAOS_RUNS ?? 2_000);
const SEED = Number(process.env.KW_CHAOS_SEED ?? 20261029);
/** Per call to an adapter: die before it, fail it, or die once it has happened. Per step: die in the middle. */
const P = { dieBefore: 0.01, fault: 0.01, dieAfter: 0.01, dieInStep: 0.03, stepRetry: 0.03 };

/** A seeded generator (mulberry32), so a failure can be replayed with its seed. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Killed extends Error {
  constructor() {
    super('killed');
  }
}
/** Kills a worker: this call and every later one throws. */
const die = (w: { dead: boolean }) => {
  w.dead = true;
  return new Killed();
};

interface Worker {
  dead: boolean;
  runtime: ReturnType<typeof createRuntime>;
}

const work: StepManifest = {
  type: 'chaos.work',
  version: 1,
  label: 'Work',
  group: 'Actions',
  icon: 'zap',
  description: 'Records each time it runs.',
  ports: [{ id: 'out', label: '' }],
  settings: [{ id: 'fail', name: 'fail', type: 'switch', props: { label: 'Fail' } }],
  output: { type: 'object' },
};

function wf(id: string, nodes: Array<Partial<WorkflowNode> & { id: string; type: string }>): WorkflowDefinition {
  const ns = [{ id: 'start', type: 'trigger.manual' }, ...nodes].map((n) => ({ settings: {}, ...n })) as WorkflowNode[];
  return { id, schemaVersion: 1, version: 1, name: id, nodes: ns, edges: ns.slice(1).map((n, i) => ({ id: `e${i + 1}`, from: ns[i].id, to: n.id })) };
}
const step = (id: string, fail = false) => ({ id, type: 'chaos.work', settings: fail ? { fail: true } : {} });
/** Three steps; two around a delay; and one that fails for good: [definition, how it must end]. */
const FLOWS: Array<[WorkflowDefinition, 'succeeded' | 'failed']> = [
  [wf('wf_three', [step('a'), step('b'), step('c')]), 'succeeded'],
  [wf('wf_delay', [step('a'), { id: 'wait', type: 'logic.delay', settings: { amount: 5, unit: 'minutes' } }, step('b')]), 'succeeded'],
  [wf('wf_fails', [step('a'), step('boom', true), step('never')]), 'failed'],
];

describe('chaos (RUN-04)', () => {
  it(`ends every one of ${RUNS} runs exactly once while workers die and adapters fail, and never repeats a saved step`, { timeout: Math.max(60_000, RUNS * 20) }, async () => {
    const rnd = random(SEED);
    const clock = new FakeClock();
    const queue = new MemoryQueue(clock);
    const storage = new MemoryStorage(clock, { outbox: queue });
    const registry = createStepRegistry([work]);

    // Every step result storage has saved; any later run of that step is a violation.
    const saved = new Set<string>();
    const repeats: string[] = [];
    const saveRun = storage.saveRun.bind(storage);
    storage.saveRun = async (stored, events, jobs) => {
      const ok = await saveRun(stored, events, jobs);
      if (ok) for (const [id, s] of Object.entries(stored.run.steps)) if (s.status === 'succeeded') saved.add(`${stored.run.id}:${id}`);
      return ok;
    };

    /** The adapters as one worker sees them: each call may kill it, before or after it happens, or fail. */
    function chaotic<T extends object>(target: T, w: { dead: boolean }, extra: Record<string | symbol, unknown> = {}): T {
      return new Proxy(target, {
        get(t, key) {
          if (key in extra) return extra[key];
          const v = Reflect.get(t, key, t) as unknown;
          if (typeof v !== 'function') return v;
          return async (...args: unknown[]) => {
            if (w.dead) throw new Killed();
            const roll = rnd();
            if (roll < P.dieBefore) throw die(w);
            if (roll < P.dieBefore + P.fault) throw new Error('adapter fault');
            const out = await (v as (...a: unknown[]) => unknown).apply(t, args);
            if (rnd() < P.dieAfter) throw die(w);
            return out;
          };
        },
      });
    }

    let deaths = 0;
    function spawn(): Worker {
      const w = { dead: false } as Worker;
      const q = chaotic(queue, w);
      // The worker's storage hands back its own queue as the outbox, as one database would.
      const s = chaotic(storage as StorageAdapter, w, { outbox: q });
      w.runtime = createRuntime({
        storage: s,
        queue: q,
        clock,
        registry,
        handlers: {
          'chaos.work': (ctx) => {
            const key = `${ctx.runId}:${ctx.node.id}`;
            if (saved.has(key)) repeats.push(key);
            if (rnd() < P.dieInStep) throw die(w);
            if (ctx.raw.fail) throw new FatalError('planned');
            if (rnd() < P.stepRetry) throw new RetryableError('busy', { retryAfterMs: 1000 });
            return { output: { key } };
          },
        },
      });
      return w;
    }

    const starter = createRuntime({ storage, queue, clock, registry, handlers: {} });
    const workers = [spawn(), spawn(), spawn()];
    const expected = new Map<string, { tenantId: string; status: string }>();
    const BATCH = 500;
    for (let from = 0; from < RUNS; from += BATCH) {
      const batch: string[] = [];
      for (let i = from; i < Math.min(RUNS, from + BATCH); i++) {
        const [def, status] = FLOWS[i % FLOWS.length];
        const tenantId = `t${i % 7}`;
        const run = await starter.start(def, {}, { tenantId, idempotencyKey: `run-${i}` });
        expected.set(run.id, { tenantId, status });
        batch.push(run.id);
      }
      let open = batch;
      for (let round = 0; open.length; round++) {
        if (round > 50_000) throw new Error(`Runs never ended (seed ${SEED}): ${open.slice(0, 5).join(', ')}`);
        const i = Math.floor(rnd() * workers.length);
        const w = workers[i];
        let ran = 0;
        try {
          ran = await w.runtime.drain({ maxJobs: 20 });
          // As work() does every minute: give runs that lost their job one again.
          if (rnd() < 0.05) await w.runtime.sweep({ quietMs: 5 * 60_000 });
        } catch {
          // A failed call, or a death: a dead worker is replaced.
        }
        if (w.dead) {
          deaths++;
          workers[i] = spawn();
        }
        if (ran) continue;
        // Nothing due for this worker: time passes, leases of the dead run out, delays end.
        clock.advance(61_000);
        const runs = await Promise.all(open.map((id) => storage.getRun(expected.get(id)!.tenantId, id)));
        open = open.filter((_, k) => !runs[k] || !FINAL_STATUSES.includes(runs[k]!.run.status));
      }
    }

    // Every run ended, once, the way its workflow says; none is lost or poisoned.
    const wrong: string[] = [];
    for (const [id, e] of expected) {
      const s = await storage.getRun(e.tenantId, id);
      if (!s) wrong.push(`${id}: lost`);
      else if (s.run.status !== e.status || (e.status === 'failed' && s.run.error?.message !== 'planned')) wrong.push(`${id}: ${s.run.status} ${s.run.error?.code ?? ''}`);
      else if (e.status === 'succeeded' && Object.values(s.run.steps).some((x) => x.status !== 'succeeded')) wrong.push(`${id}: a step didn't succeed`);
      const ends = (await storage.listEvents(e.tenantId, id)).filter((x) => x.type === 'run.succeeded' || x.type === 'run.failed');
      if (s && ends.length !== 1) wrong.push(`${id}: ended ${ends.length} times`);
    }
    expect(wrong.slice(0, 10), `seed ${SEED}`).toEqual([]);
    expect(repeats.slice(0, 10), `seed ${SEED}: steps that ran again after their result was saved`).toEqual([]);
    expect(expected.size).toBe(RUNS);
    // The chaos was real, and the check had results to guard.
    expect(deaths).toBeGreaterThan(RUNS / 10);
    expect(saved.size).toBeGreaterThan(RUNS);
  });
});
