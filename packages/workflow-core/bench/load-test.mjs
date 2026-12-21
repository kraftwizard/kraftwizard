#!/usr/bin/env node
/**
 * The Phase B Postgres load test (RUN-31, R3, Q10): fair queuing with one
 * tenant's backlog of 100,000 jobs, dequeue time as the backlog grows,
 * end-to-end throughput of the runtime on Postgres, and the section 10.9
 * default limits. The numbers go into docs/postgres.md (DEV-06).
 *
 *   npm run build -w @kraftwizard/workflow-core
 *   node packages/workflow-core/bench/load-test.mjs [--quick]
 *
 * Uses KW_PG_URL, or starts a throwaway cluster from the local PostgreSQL
 * install (KW_PG_BIN, Homebrew's postgresql@16, or pg_config). Results are
 * written to bench/results/<date>.json with the hardware they came from.
 */
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { cpus, totalmem, tmpdir, platform, release } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import pg from 'pg';
import { createRuntime } from '../dist/index.js';
import { migrate, postgresQueue, postgresStorage } from '../dist/postgres.js';

const here = dirname(fileURLToPath(import.meta.url));
const run = promisify(execFile);
const QUICK = process.argv.includes('--quick');
const BIG = QUICK ? 10_000 : 100_000;

/* ------------------------------- Postgres ------------------------------- */

async function startPostgres() {
  if (process.env.KW_PG_URL) return { pool: new pg.Pool({ connectionString: process.env.KW_PG_URL, max: 40 }), stop: async () => {}, version: null, own: false };
  const candidates = [process.env.KW_PG_BIN, '/opt/homebrew/opt/postgresql@16/bin', '/usr/local/opt/postgresql@16/bin'];
  try {
    candidates.push(execFileSync('pg_config', ['--bindir'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
  } catch {
    // Not on PATH.
  }
  const bin = candidates.find((d) => d && existsSync(join(d, 'initdb')));
  if (!bin) throw new Error('No PostgreSQL found: set KW_PG_URL or KW_PG_BIN');
  const base = tmpdir().length > 60 && existsSync('/tmp') ? '/tmp' : tmpdir();
  const dir = mkdtempSync(join(base, 'kwload-'));
  const env = { ...process.env, LC_ALL: 'C' };
  await run(join(bin, 'initdb'), ['-D', join(dir, 'data'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--no-locale', '--no-sync'], { env });
  const port = await new Promise((resolve) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
  // Stock settings apart from a larger connection limit; durability stays on (fsync on) so the numbers are honest.
  await run(join(bin, 'pg_ctl'), ['-D', join(dir, 'data'), '-l', join(dir, 'log'), '-w', '-o', `-p ${port} -k '${dir}' -c listen_addresses='' -c max_connections=100`, 'start'], { env });
  const pool = new pg.Pool({ host: dir, port, user: 'postgres', database: 'postgres', max: 40 });
  const version = (await pool.query('SHOW server_version')).rows[0].server_version;
  return {
    pool,
    version,
    own: true,
    stop: async () => {
      await pool.end();
      await run(join(bin, 'pg_ctl'), ['-D', join(dir, 'data'), '-m', 'fast', '-w', 'stop'], { env }).catch(() => undefined);
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/* -------------------------------- helpers -------------------------------- */

const ms = (t0) => Number(process.hrtime.bigint() - t0) / 1e6;
const now = () => process.hrtime.bigint();
const pct = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : null;
};
const round = (x, d = 1) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
let schemaN = 0;
async function freshSchema(pool) {
  const schema = `kw_load_${process.pid}_${++schemaN}`;
  await migrate(pool, { schema });
  return schema;
}

/** Enqueues `n` jobs for one tenant through the adapter (so ranks are real), `parallel` at a time. */
async function fill(q, tenantId, n, parallel = 32) {
  let i = 0;
  await Promise.all(
    Array.from({ length: parallel }, async () => {
      while (i < n) {
        const k = i++;
        await q.enqueue({ kind: 'advance', tenantId, runId: `${tenantId}_${k}` });
      }
    })
  );
}

/* --------------------------- 1. fair queuing --------------------------- */

async function fairQueuing(pool) {
  const schema = await freshSchema(pool);
  const q = postgresQueue(pool, { schema });
  const t0 = now();
  await fill(q, 'big', BIG);
  const enqueueMs = ms(t0);

  // The big tenant is already being worked through when the small one arrives.
  const head = await q.dequeue({ limit: 500, leaseMs: 60_000 });
  for (const j of head) await q.ack(j);

  await fill(q, 'small', 10, 1);
  const workers = 8;
  const batch = 20;
  let leasedBefore = 0;
  let smallDone = 0;
  let smallLastAtMs = null;
  const t1 = now();
  // Eight workers dequeue in parallel until the small tenant's ten jobs are all leased.
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (smallDone < 10) {
        const got = await q.dequeue({ limit: batch, leaseMs: 60_000 });
        for (const j of got) {
          if (j.tenantId === 'small') {
            smallDone++;
            if (smallDone === 10) smallLastAtMs = ms(t1);
          } else if (smallDone < 10) leasedBefore++;
          await q.ack(j);
        }
        if (!got.length) break;
      }
    })
  );
  await pool.query(`DROP SCHEMA "${schema}" CASCADE`);
  return { bigBacklog: BIG, enqueueMs: round(enqueueMs), enqueuePerSecond: Math.round(BIG / (enqueueMs / 1000)), workers, batch, bigJobsLeasedBeforeSmallFinished: leasedBefore, smallAllLeasedAfterMs: round(smallLastAtMs) };
}

/* -------------------- 2. dequeue time against backlog -------------------- */

async function dequeueVsBacklog(pool) {
  const sizes = QUICK ? [1_000, 10_000] : [1_000, 10_000, 100_000];
  const out = [];
  for (const size of sizes) {
    const schema = await freshSchema(pool);
    const q = postgresQueue(pool, { schema });
    // Many tenants, as in a SaaS: 50 tenants share the backlog.
    await Promise.all(Array.from({ length: 50 }, (_, t) => fill(q, `t${t}`, Math.ceil(size / 50), 4)));
    await pool.query(`VACUUM ANALYZE "${schema}".jobs`);
    const times = [];
    for (let i = 0; i < 100; i++) {
      const t0 = now();
      const got = await q.dequeue({ limit: 10, leaseMs: 60_000, tenantCap: () => 50 });
      times.push(ms(t0));
      for (const j of got) await q.ack(j);
    }
    out.push({ backlog: size, tenants: 50, dequeueOf10: { p50: round(pct(times, 50), 2), p95: round(pct(times, 95), 2), max: round(Math.max(...times), 2) } });
    await pool.query(`DROP SCHEMA "${schema}" CASCADE`);
  }
  return out;
}

/* ------------------------ 3. end-to-end throughput ------------------------ */

const fourSteps = {
  id: 'wf_load',
  schemaVersion: 1,
  name: 'Load',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: { inputs: 'email\nscore' } },
    { id: 'tag', type: 'util.set', settings: { name: 'domain', value: '{{start.email | domain}}' } },
    { id: 'hot', type: 'logic.if', settings: { logic: 'all', conditions: [{ left: '{{start.score}}', op: 'gte', right: '50' }] } },
    { id: 'shape', type: 'util.transform', settings: { mapping: 'domain: {{vars.domain}}\nscore: {{start.score}}\nemail: {{start.email | lower}}' } },
  ],
  edges: [
    { id: 'e1', from: 'start', to: 'tag' },
    { id: 'e2', from: 'tag', to: 'hot' },
    { id: 'e3', from: 'hot', to: 'shape', port: 'true' },
  ],
};

async function throughput(pool, { runs, tenants, concurrency }) {
  const schema = await freshSchema(pool);
  const storage = postgresStorage(pool, { schema });
  const queue = postgresQueue(pool, { schema });
  const runtime = createRuntime({ storage, queue, tenantConcurrency: concurrency });
  const ids = [];
  const t0 = now();
  for (let i = 0; i < runs; i++) {
    const tenantId = `t${i % tenants}`;
    ids.push([tenantId, (await runtime.start(fourSteps, { email: `P${i}@Example.com`, score: (i * 37) % 100 }, { tenantId })).id]);
  }
  const startMs = ms(t0);
  const t1 = now();
  const workers = runtime.work({ concurrency, pollMs: 20 });
  for (;;) {
    const { rows } = await pool.query(`SELECT count(*)::int AS n FROM "${schema}".runs WHERE status NOT IN ('succeeded','failed','filtered','cancelled','timed_out')`);
    if (rows[0].n === 0) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  const workMs = ms(t1);
  await workers.stop();
  const { rows } = await pool.query(
    `SELECT status, count(*)::int AS n,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM ((run->>'endedAt')::timestamptz - (run->>'startedAt')::timestamptz)) * 1000) AS p50,
            percentile_cont(0.95) WITHIN GROUP (ORDER BY extract(epoch FROM ((run->>'endedAt')::timestamptz - (run->>'startedAt')::timestamptz)) * 1000) AS p95
     FROM "${schema}".runs GROUP BY status`
  );
  const steps = (await pool.query(`SELECT sum(jsonb_array_length(jsonb_path_query_array(run, '$.steps.*')))::int AS n FROM "${schema}".runs`)).rows[0].n;
  const lost = runs - rows.reduce((a, r) => a + r.n, 0);
  await pool.query(`DROP SCHEMA "${schema}" CASCADE`);
  return {
    runs,
    tenants,
    concurrency,
    stepsPerRun: 4,
    startRunsPerSecond: Math.round(runs / (startMs / 1000)),
    runsPerSecond: Math.round(runs / (workMs / 1000)),
    stepsPerSecond: Math.round(steps / (workMs / 1000)),
    statuses: Object.fromEntries(rows.map((r) => [r.status, r.n])),
    lostRuns: lost,
    runTimeMs: { p50: round(rows.find((r) => r.status === 'succeeded')?.p50), p95: round(rows.find((r) => r.status === 'succeeded')?.p95) },
  };
}

/* --------------------------- 4. the 10.9 limits --------------------------- */

async function limits(pool) {
  const schema = await freshSchema(pool);
  const runtime = createRuntime({ storage: postgresStorage(pool, { schema }), queue: postgresQueue(pool, { schema }) });
  const settle = async (r) => {
    for (;;) {
      await runtime.drain();
      const cur = await runtime.get('t1', r.id);
      if (!['queued', 'running'].includes(cur.status)) return cur;
    }
  };
  const results = {};

  // A 1 MB trigger payload is accepted; one byte over is refused.
  const payload = (bytes) => ({ blob: 'x'.repeat(bytes - 11) });
  const manual = { id: 'wf_lim', schemaVersion: 1, name: 'Limits', nodes: [{ id: 'start', type: 'trigger.manual', settings: {} }], edges: [] };
  let t0 = now();
  const atCap = await settle(await runtime.start(manual, payload(1_000_000), { tenantId: 't1' }));
  results.payloadAtCap = { bytes: 1_000_000, status: atCap.status, ms: round(ms(t0)) };
  results.payloadOverCap = await runtime.start(manual, payload(1_000_001), { tenantId: 't1' }).then(
    () => 'accepted',
    (e) => e.code ?? e.message
  );

  // A step output of 256 KB stays inline; a larger one goes to a blob.
  const big = (n) => ({
    ...manual,
    nodes: [...manual.nodes, { id: 'out', type: 'util.set', settings: { name: 'v', value: 'y'.repeat(n) } }],
    edges: [{ id: 'e1', from: 'start', to: 'out' }],
  });
  // Rendered settings are capped at 1,000,000 characters by the expression budget (SEC-06).
  for (const [name, n] of [['inline', 200 * 1024], ['byReference', 600 * 1024]]) {
    t0 = now();
    const r = await settle(await runtime.start(big(n), {}, { tenantId: 't1' }));
    results[`output_${name}`] = { bytes: n, status: r.status, storedByReference: !!r.steps.out.outputRef, ms: round(ms(t0)) };
  }

  // For each over the default item cap, with a one-step body.
  const loop = () => ({
    ...manual,
    nodes: [
      { id: 'start', type: 'trigger.manual', settings: {} },
      { id: 'each', type: 'logic.loop', settings: { items: '{{start.items}}', onItemError: 'stop', cap: 1000 } },
      { id: 'body', type: 'util.set', settings: { name: 'last', value: '{{item}}' } },
    ],
    edges: [
      { id: 'e1', from: 'start', to: 'each' },
      { id: 'e2', from: 'each', to: 'body', port: 'each' },
    ],
  });
  for (const items of [400, 1000]) {
    t0 = now();
    const r = await settle(await runtime.start(loop(), { items: Array.from({ length: items }, (_, i) => i) }, { tenantId: 't1' }));
    results[`forEach_${items}`] = { items, status: r.status, error: r.error?.code ?? null, ms: round(ms(t0)) };
  }
  await pool.query(`DROP SCHEMA "${schema}" CASCADE`);
  return results;
}

/* ---------------------------------- main ---------------------------------- */

const pgi = await startPostgres();
try {
  const machine = {
    cpu: platform() === 'darwin' ? execFileSync('sysctl', ['-n', 'machdep.cpu.brand_string'], { encoding: 'utf8' }).trim() : cpus()[0]?.model,
    cores: cpus().length,
    memoryGb: Math.round(totalmem() / 2 ** 30),
    os: `${platform()} ${release()}`,
    node: process.version,
    postgres: pgi.version ?? 'external (KW_PG_URL)',
    postgresSettings: pgi.own ? 'stock, fsync on, max_connections 100, same machine over a unix socket' : 'as configured',
    pool: 40,
  };
  console.log('machine', machine);
  const results = { date: new Date().toISOString(), quick: QUICK, machine };
  results.fairQueuing = await fairQueuing(pgi.pool);
  console.log('fair queuing', results.fairQueuing);
  results.dequeueVsBacklog = await dequeueVsBacklog(pgi.pool);
  console.log('dequeue vs backlog', JSON.stringify(results.dequeueVsBacklog));
  results.throughput = [];
  for (const concurrency of [8, 32]) {
    const r = await throughput(pgi.pool, { runs: QUICK ? 500 : 5000, tenants: 20, concurrency });
    results.throughput.push(r);
    console.log('throughput', r);
  }
  results.limits = await limits(pgi.pool);
  console.log('limits', results.limits);
  mkdirSync(join(here, 'results'), { recursive: true });
  const file = join(here, 'results', `${results.date.slice(0, 10)}${QUICK ? '-quick' : ''}.json`);
  writeFileSync(file, `${JSON.stringify(results, null, 2)}\n`);
  console.log(`\nwrote ${file}`);
} finally {
  await pgi.stop();
}
