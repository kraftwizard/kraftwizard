#!/usr/bin/env node
/**
 * Many worker processes on one Postgres (G-41): runs per second with 1, 2,
 * 4, 8, 12 and 16 processes, and how many statements touching the queue's shared
 * rows — `queue_meta`'s rank floor, and each tenant's rank in
 * `queue_tenants`, which every enqueue writes — wait on a lock, sampled
 * from pg_stat_activity while they run. Point `KW_PG_URL` at PgBouncer
 * (transaction pooling) to measure through it; `KW_PG_DIRECT_URL`, when
 * set, is used for `migrate()`, which takes a session-level advisory lock
 * and so needs a direct connection.
 *
 *   npm run build -w @kraftwizard/workflow-core
 *   KW_PG_URL=postgres://… node packages/workflow-core/bench/workers.mjs [--quick]
 *
 * Results go to bench/results/<date>-workers.json.
 */
import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, platform, release, totalmem } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.env.KW_PG_URL;
const QUICK = process.argv.includes('--quick');
const RUNS = Number(process.env.KW_RUNS) || (QUICK ? 600 : 5000);
// With KW_STEP_MS, each step waits that long, as a call to an outside API does: workers then wait on I/O, not on CPU.
const STEP_MS = Number(process.env.KW_STEP_MS) || 0;
const WAIT = { type: 'bench.wait', version: 1, label: 'Wait', group: 'Actions', icon: 'clock', description: 'Waits like an API call', ports: [{ id: 'out', label: '' }], settings: [], output: { type: 'object' }, external: false };
const stepType = STEP_MS ? 'bench.wait' : 'util.set';
const def = {
  id: 'wf_bench', schemaVersion: 1, name: 'bench',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {} },
    { id: 'a', type: stepType, settings: { name: 'a', value: '{{start.n}}' } },
    { id: 'b', type: stepType, settings: { name: 'b', value: '{{vars.a}}' } },
  ],
  edges: [{ id: 'e1', from: 'start', to: 'a' }, { id: 'e2', from: 'a', to: 'b' }],
};
const registry = async () => {
  const { createStepRegistry } = await import('../dist/index.js');
  const r = createStepRegistry();
  r.register(WAIT);
  return r;
};
const handlers = { 'bench.wait': () => new Promise((r) => setTimeout(() => r({ output: {} }), STEP_MS)) };

if (process.argv[2] === '--worker') {
  // A worker process: works jobs until its parent says stop.
  const { createRuntime } = await import('../dist/index.js');
  const { postgresAdapters } = await import('../dist/postgres.js');
  const pool = new pg.Pool({ connectionString: url, max: 12 });
  const runtime = createRuntime({ ...postgresAdapters(pool, { schema: process.argv[3] }), registry: await registry(), handlers });
  const w = runtime.work({ concurrency: 10, pollMs: 20, scheduleEveryMs: 1e9, sweepEveryMs: 0, pruneEveryMs: 0 });
  process.on('message', async () => {
    await w.stop({ deadlineMs: 5000 });
    await pool.end();
    process.exit(0);
  });
} else {
  if (!url) throw new Error('Set KW_PG_URL');
  const { createRuntime } = await import('../dist/index.js');
  const { migrate, postgresAdapters } = await import('../dist/postgres.js');
  const pool = new pg.Pool({ connectionString: url, max: 20 });
  const direct = new pg.Pool({ connectionString: process.env.KW_PG_DIRECT_URL ?? url, max: 2 });
  const results = [];
  const counts = (process.env.KW_PROCESSES ?? '1,2,4,8,12,16').split(',').map(Number);
  for (const n of counts) {
    const schema = `kw_bench_workers_${n}`;
    await direct.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await migrate(direct, { schema });
    const runtime = createRuntime({ ...postgresAdapters(pool, { schema }), registry: await registry() });
    for (let i = 0; i < RUNS; i += 50) await Promise.all(Array.from({ length: 50 }, (_, k) => runtime.start(def, { n: i + k }, { tenantId: `t${(i + k) % 20}` })));
    const children = Array.from({ length: n }, () => fork(fileURLToPath(import.meta.url), ['--worker', schema], { env: process.env }));
    const started = Date.now();
    let samples = 0;
    let waiting = 0;
    for (;;) {
      const { rows } = await pool.query(`SELECT count(*)::int AS n FROM ${schema}.runs WHERE status = 'succeeded'`);
      const lock = await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%queue_meta%'`);
      samples++;
      waiting += lock.rows[0].n;
      if (rows[0].n >= RUNS || Date.now() - started > 600_000) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const ms = Date.now() - started;
    for (const c of children) c.send('stop');
    await Promise.all(children.map((c) => new Promise((r) => c.on('exit', r))));
    results.push({ processes: n, stepMs: STEP_MS, runs: RUNS, ms, runsPerSecond: Math.round((RUNS / ms) * 1000), queueLockWaitsPerSample: +(waiting / samples).toFixed(2) });
    console.log(results.at(-1));
  }
  const out = { date: new Date().toISOString(), via: process.env.KW_PG_DIRECT_URL ? 'pgbouncer' : 'direct', node: process.version, platform: `${platform()} ${release()}`, cpus: cpus().length, loadAverage: loadavg().map((l) => +l.toFixed(1)), memoryGb: Math.round(totalmem() / 2 ** 30), server: (await pool.query('SHOW server_version')).rows[0].server_version, quick: QUICK, results };
  mkdirSync(join(here, 'results'), { recursive: true });
  writeFileSync(join(here, 'results', `${out.date.slice(0, 10)}-workers${STEP_MS ? `-io${STEP_MS}` : ''}${out.via === 'pgbouncer' ? '-pgbouncer' : ''}.json`), `${JSON.stringify(out, null, 2)}\n`);
  await pool.end();
  await direct.end();
}
