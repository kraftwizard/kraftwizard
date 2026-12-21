/**
 * The Postgres adapters against the conformance suite (DEV-05), on a real
 * database: `KW_PG_URL` if set, otherwise a throwaway cluster started from
 * the local PostgreSQL install in a temp directory, listening only on a unix
 * socket there. Each test gets its own schema, so none share data.
 */
import { createRuntime } from '../runtime/engine';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import { describeCreateRunConformance, describeDurabilityConformance, describeQueueConformance, describeStorageConformance } from '../testing/conformance';
import { SCHEMA_SQL, migrate, postgresAdapters, postgresInboundLimiter, postgresQueue, postgresStorage } from './index';

const run = promisify(execFile);
const url = process.env.KW_PG_URL;

/** The directory holding initdb and pg_ctl: KW_PG_BIN, Homebrew's PostgreSQL 16, or pg_config's. */
function findBin(): string | undefined {
  const candidates = [process.env.KW_PG_BIN, '/opt/homebrew/opt/postgresql@16/bin', '/usr/local/opt/postgresql@16/bin'];
  try {
    candidates.push(execFileSync('pg_config', ['--bindir'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
  } catch {
    // Not on PATH.
  }
  return candidates.find((d): d is string => Boolean(d) && existsSync(join(d!, 'initdb')) && existsSync(join(d!, 'pg_ctl')));
}

const bin = url ? undefined : findBin();

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const address = srv.address();
      srv.close(() => (typeof address === 'object' && address ? resolve(address.port) : reject(new Error('No port'))));
    });
  });
}

// CI sets KW_REQUIRE_PG=1, so a missing database fails the run instead of skipping it (G-11).
if (!url && !bin && process.env.KW_REQUIRE_PG === '1') {
  describe('Postgres adapters', () => {
    it('needs a database: set KW_PG_URL or install PostgreSQL', () => {
      throw new Error('KW_REQUIRE_PG=1, but there is no KW_PG_URL and no local PostgreSQL');
    });
  });
} else if (!url && !bin) {
  describe.skip('Postgres adapters: skipped, set KW_PG_URL or install PostgreSQL (no initdb found)', () => {
    it('needs a database', async () => {});
  });
} else {
  describe('Postgres adapters', () => {
    let pool: pg.Pool | undefined;
    let dir: string | undefined;
    const schemas: string[] = [];
    /** How a child process reaches the same database. */
    let conn: Record<string, string> = {};

    beforeAll(async () => {
      if (url) {
        pool = new pg.Pool({ connectionString: url, max: 10 });
        conn = { KW_PG_URL: url };
        return;
      }
      // A unix socket path is capped at 103 bytes on macOS, so fall back to /tmp when TMPDIR is long.
      const base = tmpdir().length > 60 && existsSync('/tmp') ? '/tmp' : tmpdir();
      dir = mkdtempSync(join(base, 'kwpg-'));
      const data = join(dir, 'data');
      // Without a valid LC_ALL, postmaster on macOS refuses to start ("became multithreaded during startup").
      const env = { ...process.env, LC_ALL: 'C' };
      await run(join(bin!, 'initdb'), ['-D', data, '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--no-locale', '--no-sync'], { env });
      const port = await freePort();
      const log = join(dir, 'log');
      try {
        // pg_ctl hands -o to a shell; no TCP listener, and durability off for speed.
        await run(join(bin!, 'pg_ctl'), ['-D', data, '-l', log, '-w', '-o', `-p ${port} -k '${dir}' -c listen_addresses='' -c fsync=off`, 'start'], { env });
      } catch (e) {
        throw new Error(`Couldn’t start a throwaway Postgres: ${existsSync(log) ? readFileSync(log, 'utf8') : String(e)}`);
      }
      pool = new pg.Pool({ host: dir, port, user: 'postgres', database: 'postgres', max: 10 });
      conn = { KW_PG_HOST: dir, KW_PG_PORT: String(port), KW_PG_USER: 'postgres', KW_PG_DATABASE: 'postgres' };
    }, 60_000);

    afterAll(async () => {
      if (pool && url) {
        for (const s of schemas) await pool.query(`DROP SCHEMA IF EXISTS "${s}" CASCADE`);
      }
      await pool?.end();
      if (dir) {
        await run(join(bin!, 'pg_ctl'), ['-D', join(dir, 'data'), '-m', 'immediate', '-w', 'stop'], { env: { ...process.env, LC_ALL: 'C' } }).catch(() => undefined);
        rmSync(dir, { recursive: true, force: true });
      }
    }, 60_000);

    let n = 0;
    const fresh = async () => {
      const schema = `kw_test_${process.pid}_${++n}`;
      schemas.push(schema);
      await migrate(pool!, { schema });
      return schema;
    };
    const t = { describe, it, expect: expect as never };

    describeStorageConformance('postgresStorage', async (clock) => postgresStorage(pool!, { clock, schema: await fresh() }), t);
    describeQueueConformance('postgresQueue', async (clock) => postgresQueue(pool!, { clock, schema: await fresh() }), t);
    describeStorageConformance('postgresAdapters’ storage, with an outbox', async (clock) => postgresAdapters(pool!, { clock, schema: await fresh() }).storage, t);
    describeDurabilityConformance('postgresAdapters', async (clock) => postgresAdapters(pool!, { clock, schema: await fresh() }), t);
    describeDurabilityConformance('postgresStorage and postgresQueue, without an outbox', async (clock) => {
      const schema = await fresh();
      return { storage: postgresStorage(pool!, { clock, schema }), queue: postgresQueue(pool!, { clock, schema }) };
    }, t);

    /*
     * Row-level security (G-40), the suites again: as a role that isn't a
     * superuser (superusers bypass row-level security), on schemas migrated
     * with its policies. The runtime connects as kw_app, a member of the
     * system role kw_wf_system; kw_host is the host app's own role, which isn't.
     */
    const pools = new Map<string, pg.Pool>();
    const rolePool = async (role: string) => {
      if (pools.has(role)) return pools.get(role)!;
      await pool!.query(`DO $$ BEGIN CREATE ROLE ${role} LOGIN PASSWORD '${role}'; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
      let p: pg.Pool;
      if (url) {
        const u = new URL(url);
        u.username = role;
        u.password = role;
        p = new pg.Pool({ connectionString: u.toString(), max: 10 });
      } else p = new pg.Pool({ host: conn.KW_PG_HOST, port: Number(conn.KW_PG_PORT), user: role, database: 'postgres', max: 10 });
      pools.set(role, p);
      return p;
    };
    const appPool = async () => {
      const p = await rolePool('kw_app');
      await pool!.query(`DO $$ BEGIN CREATE ROLE kw_wf_system NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$; GRANT kw_wf_system TO kw_app`);
      return p;
    };
    const rlsSchema = async () => {
      const schema = await fresh();
      await appPool();
      await migrate(pool!, { schema, rowLevelSecurity: true, systemRole: 'kw_wf_system' });
      for (const role of ['kw_app', 'kw_host']) {
        await pool!.query(`DO $$ BEGIN CREATE ROLE ${role} LOGIN PASSWORD '${role}'; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
        await pool!.query(`GRANT USAGE ON SCHEMA "${schema}" TO ${role}; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "${schema}" TO ${role}; GRANT USAGE ON ALL SEQUENCES IN SCHEMA "${schema}" TO ${role}`);
      }
      return schema;
    };
    afterAll(async () => {
      await Promise.all([...pools.values()].map((p) => p.end()));
    });
    describeStorageConformance('postgresAdapters with row-level security', async (clock) => postgresAdapters(await appPool(), { clock, schema: await rlsSchema(), rowLevelSecurity: true }).storage, t);
    describeQueueConformance('postgresQueue with row-level security', async (clock) => postgresQueue(await appPool(), { clock, schema: await rlsSchema(), rowLevelSecurity: true }), t);
    describeDurabilityConformance('postgresAdapters with row-level security', async (clock) => postgresAdapters(await appPool(), { clock, schema: await rlsSchema(), rowLevelSecurity: true }), t);
    describeCreateRunConformance('postgresAdapters', async (clock, onCreateRun) => postgresAdapters(pool!, { clock, schema: await fresh(), onCreateRun }), t);
    describeCreateRunConformance('postgresStorage and postgresQueue, without an outbox', async (clock, onCreateRun) => {
      const schema = await fresh();
      return { storage: postgresStorage(pool!, { clock, schema, onCreateRun }), queue: postgresQueue(pool!, { clock, schema }) };
    }, t);
    describeCreateRunConformance('postgresAdapters with row-level security', async (clock, onCreateRun) => postgresAdapters(await appPool(), { clock, schema: await rlsSchema(), rowLevelSecurity: true, onCreateRun }), t);

    describe('a host’s write in the transaction that creates a run', () => {
      const base = { workflowId: 'wf_a', version: 1, definitionHash: 'sha256:0', schemaVersion: 1, mode: 'production' as const, status: 'queued' as const, input: {}, trigger: { nodeId: 't', type: 'trigger.manual' }, activeMs: 0, steps: {} };
      const st = { next: null, data: {}, vars: {}, loops: [], executed: 0, attempt: 0 };
      for (const idempotent of [false, true]) {
        it(`commits with the run or not at all${idempotent ? ', with an idempotency key' : ''}`, async () => {
          const schema = await fresh();
          await pool!.query(`CREATE TABLE "${schema}".host_meter (host_ref text PRIMARY KEY, run_id text NOT NULL)`);
          let fail: 'host' | 'after' | undefined;
          const storage = postgresStorage(pool!, {
            schema,
            onCreateRun: async ({ run }, tx) => {
              // The run is already there in the transaction the host writes in.
              expect((await tx.query(`SELECT id FROM "${schema}".runs WHERE id = $1`, [run.id])).rows).toEqual([{ id: run.id }]);
              await tx.query(`INSERT INTO "${schema}".host_meter (host_ref, run_id) VALUES ($1, $2)`, [run.hostRef, run.id]);
              if (fail === 'after') throw new Error('refused after writing');
            },
          });
          const make = (id: string, hostRef: string) => ({ ...base, tenantId: 't1', id, hostRef, queuedAt: new Date().toISOString(), ...(idempotent ? { idempotencyKey: `k_${id}` } : {}) });
          const meter = async () => (await pool!.query(`SELECT host_ref, run_id FROM "${schema}".host_meter ORDER BY host_ref`)).rows;
          expect((await storage.createRun(make('run_ok', 'ref_ok'), st, [], 60_000)).created).toBe(true);
          // Regression: a count kept after the run committed was lost to a crash in between. Here a write that fails takes the run with it…
          fail = 'after';
          await expect(storage.createRun(make('run_after', 'ref_after'), st, [], 60_000)).rejects.toThrow('refused after writing');
          // …and a host write the database refuses (a used reservation) does too.
          fail = 'host';
          await expect(storage.createRun(make('run_dup', 'ref_ok'), st, [], 60_000)).rejects.toThrow(/duplicate key/);
          expect(await meter()).toEqual([{ host_ref: 'ref_ok', run_id: 'run_ok' }]);
          expect((await pool!.query(`SELECT id FROM "${schema}".runs ORDER BY id`)).rows).toEqual([{ id: 'run_ok' }]);
        });
      }
    });

    describe('row-level security (G-40)', () => {
      it('lets a query touch only the rows of the tenant it names, and none when it names none', async () => {
        const schema = await rlsSchema();
        const p = await appPool();
        const { storage } = postgresAdapters(p, { schema, rowLevelSecurity: true });
        const base = { workflowId: 'wf_a', version: 1, definitionHash: 'sha256:0', schemaVersion: 1, mode: 'production' as const, status: 'queued' as const, input: {}, trigger: { nodeId: 'evt', type: 'trigger.event' }, queuedAt: new Date().toISOString(), activeMs: 0, steps: {} };
        const st = { next: null, data: {}, vars: {}, loops: [], executed: 0, attempt: 0 };
        await storage.createRun({ ...base, tenantId: 't1', id: 'run_a' }, st, [], 0);
        await storage.createRun({ ...base, tenantId: 't2', id: 'run_b' }, st, [], 0);
        // A query that names no tenant — a forgotten filter, a stray tool — finds nothing.
        expect((await p.query(`SELECT id FROM "${schema}".runs`)).rows).toEqual([]);
        const c = await p.connect();
        try {
          await c.query('BEGIN');
          await c.query(`SELECT set_config('kraftwizard.tenant_id', 't1', true)`);
          // Even without a tenant filter in the query, only t1's row.
          expect((await c.query(`SELECT id FROM "${schema}".runs`)).rows).toEqual([{ id: 'run_a' }]);
          // And it can't write another tenant's row.
          await expect(c.query(`INSERT INTO "${schema}".blobs (tenant_id, ref, run_id, data) VALUES ('t2', 'x', 'run_b', 'y')`)).rejects.toThrow(/row-level security/);
          await c.query('ROLLBACK');
        } finally {
          c.release();
        }
        expect((await storage.getRun('t2', 'run_b'))!.run.id).toBe('run_b');
        // Starting again doesn't take the policies' locks once they're there (G-09), and keeps the system role.
        const started = Date.now();
        await migrate(pool!, { schema, rowLevelSecurity: true });
        expect(Date.now() - started < 1000).toBe(true);
        expect((await storage.stuckRuns!({ quietBefore: new Date(Date.now() + 60_000).toISOString(), limit: 10 })).map((r) => r.runId).sort()).toEqual(['run_a', 'run_b']);
      });

      it('lets only a member of the system role scan across tenants, so the host app’s own role can’t read every tenant', async () => {
        const schema = await rlsSchema();
        const { storage } = postgresAdapters(await appPool(), { schema, rowLevelSecurity: true });
        const base = { workflowId: 'wf_a', version: 1, definitionHash: 'sha256:0', schemaVersion: 1, mode: 'production' as const, status: 'queued' as const, input: {}, trigger: { nodeId: 'evt', type: 'trigger.event' }, queuedAt: new Date().toISOString(), activeMs: 0, steps: {} };
        const st = { next: null, data: {}, vars: {}, loops: [], executed: 0, attempt: 0 };
        await storage.createRun({ ...base, tenantId: 't1', id: 'run_a' }, st, [], 0);
        await storage.createRun({ ...base, tenantId: 't2', id: 'run_b' }, st, [], 0);
        const host = await rolePool('kw_host');
        const c = await host.connect();
        try {
          await c.query('BEGIN');
          await c.query(`SELECT set_config('kraftwizard.scope', 'all', true)`);
          // Regression: any role could say scope = 'all' and read, or write, every tenant's rows.
          expect((await c.query(`SELECT id FROM "${schema}".runs`)).rows).toEqual([]);
          await expect(c.query(`INSERT INTO "${schema}".blobs (tenant_id, ref, run_id, data) VALUES ('t2', 'x', 'run_b', 'y')`)).rejects.toThrow(/row-level security/);
          await c.query('ROLLBACK');
        } finally {
          c.release();
        }
        // Through the adapter, that role's scans say why rather than finding nothing; its tenant's own rows still work.
        const { storage: hosted, queue } = postgresAdapters(host, { schema, rowLevelSecurity: true });
        await expect(hosted.stuckRuns!({ quietBefore: new Date(Date.now() + 60_000).toISOString(), limit: 10 })).rejects.toThrow(/system role/);
        await expect(queue.dequeue({ limit: 1, leaseMs: 1000 })).rejects.toThrow(/system role/);
        expect((await hosted.getRun('t1', 'run_a'))!.run.id).toBe('run_a');
        expect(await hosted.claimOnce('t1\u0001k', 1000)).toBe(true);
      });

      it('refuses a system role that doesn’t exist, and moves to one given later', async () => {
        const schema = await rlsSchema();
        await expect(migrate(pool!, { schema, rowLevelSecurity: true, systemRole: 'kw_no_such_role' })).rejects.toThrow(/doesn't exist/);
        await pool!.query(`DO $$ BEGIN CREATE ROLE kw_wf_system2 NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
        await migrate(pool!, { schema, rowLevelSecurity: true, systemRole: 'kw_wf_system2' });
        const { storage } = postgresAdapters(await appPool(), { schema, rowLevelSecurity: true });
        await expect(storage.stuckRuns!({ quietBefore: new Date().toISOString(), limit: 1 })).rejects.toThrow(/system role/);
        await pool!.query('GRANT kw_wf_system2 TO kw_app');
        await expect(storage.stuckRuns!({ quietBefore: new Date().toISOString(), limit: 1 })).resolves.toEqual([]);
        await pool!.query('REVOKE kw_wf_system2 FROM kw_app');
      });
    });

    describe('a worker killed mid-run (G-02)', () => {
      let worker = '';
      const modules = fileURLToPath(new URL('../../../../node_modules', import.meta.url));
      beforeAll(async () => {
        // The worker runs as a plain Node program: bundled, with pg loaded from node_modules.
        const { build } = await import('esbuild');
        worker = join(mkdtempSync(join(tmpdir(), 'kwworker-')), 'worker.cjs');
        await build({ entryPoints: [fileURLToPath(new URL('./crash-worker.fixture.ts', import.meta.url))], bundle: true, platform: 'node', format: 'cjs', external: ['pg'], outfile: worker, logLevel: 'silent' });
      }, 60_000);
      const def = {
        id: 'wf_crash', schemaVersion: 1, name: 'crash',
        nodes: [
          { id: 'start', type: 'trigger.manual', settings: {} },
          { id: 'a', type: 'email.send', settings: { to: 'a@example.com', subject: 'a', body: 'a' } },
          { id: 'b', type: 'email.send', settings: { to: 'b@example.com', subject: 'b', body: 'b' } },
        ],
        edges: [{ id: 'e1', from: 'start', to: 'a' }, { id: 'e2', from: 'a', to: 'b' }],
      };
      const cases = [
        { outbox: true, crash: 'after-save', calls: ['a', 'b'], title: 'just after a step’s save commits loses nothing and repeats nothing, with the outbox' },
        { outbox: true, crash: 'in-step', calls: ['a', 'a', 'b'], title: 'inside a step: another worker runs that step again once the lease runs out, then the rest' },
        { outbox: false, crash: 'after-save', calls: ['a', 'b'], title: 'just after a save commits, without the outbox, still loses nothing' },
      ];
      for (const c of cases) {
        it(c.title, async () => {
          const schema = await fresh();
          const calls = join(mkdtempSync(join(tmpdir(), 'kwcrash-')), 'calls');
          writeFileSync(calls, '');
          const clock = { t: Date.now(), now() { return this.t; } };
          const mine = c.outbox ? postgresAdapters(pool!, { clock, schema }) : { storage: postgresStorage(pool!, { clock, schema }), queue: postgresQueue(pool!, { clock, schema }) };
          const runtime = createRuntime({ ...mine, clock, handlers: { 'email.send': (ctx) => (appendFileSync(calls, `${ctx.node.id}\n`), { output: {} }) } });
          const r = await runtime.start(def, {}, { tenantId: 't1' });
          const child = spawn(process.execPath, [worker], { env: { ...process.env, ...conn, NODE_PATH: modules, KW_PG_SCHEMA: schema, KW_OUTBOX: c.outbox ? '1' : '0', KW_CRASH: c.crash, KW_CALLS: calls }, stdio: ['ignore', 'ignore', 'pipe'] });
          let stderr = '';
          child.stderr.on('data', (d) => (stderr += String(d)));
          const signal = await new Promise<string | null>((res) => child.on('exit', (_code, sig) => res(sig)));
          expect(signal, stderr).toBe('SIGKILL');
          // This process takes over once the dead worker's lease has run out.
          clock.t = Date.now() + 120_000;
          for (let i = 0; i < 4; i++) {
            await runtime.drain();
            await runtime.sweep({ quietMs: 60_000 });
            clock.t += 600_000;
          }
          expect((await runtime.get('t1', r.id))!.status).toBe('succeeded');
          expect(readFileSync(calls, 'utf8').trim().split('\n')).toEqual(c.calls);
        }, 60_000);
      }
    });

    describe('schema', () => {
      it('migrates idempotently', async () => {
        const schema = await fresh();
        await migrate(pool!, { schema });
        const { rows } = await pool!.query(`SELECT max(version)::int AS v FROM "${schema}".migrations`);
        expect(rows).toEqual([{ v: 6 }]);
      });

      it('lets processes starting on an empty database at once take turns, however long the first migration takes', async () => {
        const schema = `kw_test_${process.pid}_${++n}`;
        schemas.push(schema);
        // Regression: waiting for the first start's turn fell under lock_timeout, so the others failed with 55P03 once a migration took longer than it.
        await Promise.all(Array.from({ length: 4 }, () => migrate(pool!, { schema, lockTimeoutMs: 1 })));
        const { rows } = await pool!.query(`SELECT max(version)::int AS v FROM "${schema}".migrations`);
        expect(rows).toEqual([{ v: 6 }]);
      });

      it('carries on when something that doesn’t take its turn makes the schema at the same moment', async () => {
        const schema = `kw_test_${process.pid}_${++n}`;
        schemas.push(schema);
        // An older runtime, or the host's own CREATE SCHEMA, mid-transaction.
        const other = await pool!.connect();
        try {
          await other.query('BEGIN');
          await other.query(`CREATE SCHEMA "${schema}"`);
          const migrating = migrate(pool!, { schema });
          // Regression: once the other committed, the first migration's CREATE SCHEMA failed with 23505.
          await expect
            .poll(async () => (await pool!.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE $1`, [`%CREATE SCHEMA IF NOT EXISTS "${schema}"%`])).rows[0].n, { timeout: 10_000 })
            .toBe(1);
          await other.query('COMMIT');
          await migrating;
        } finally {
          other.release();
        }
        const { rows } = await pool!.query(`SELECT max(version)::int AS v FROM "${schema}".migrations`);
        expect(rows).toEqual([{ v: 6 }]);
      }, 30_000);

      it('takes no lock on a current schema at start, so runs and jobs stay readable (G-09)', async () => {
        const schema = await fresh();
        // A long transaction reading the tables: an ACCESS EXCLUSIVE lock would wait behind it, and every reader behind that.
        const reader = await pool!.connect();
        try {
          await reader.query('BEGIN');
          await reader.query(`SELECT count(*) FROM "${schema}".runs`);
          await reader.query(`SELECT count(*) FROM "${schema}".jobs`);
          const started = Date.now();
          await migrate(pool!, { schema, lockTimeoutMs: 500 });
          expect(Date.now() - started < 400).toBe(true);
        } finally {
          await reader.query('ROLLBACK');
          reader.release();
        }
      });

      it('upgrades a version 3 schema with a lock timeout, building new indexes concurrently (G-09)', async () => {
        const schema = await fresh();
        const s = `"${schema}"`;
        // Back to version 3.
        await pool!.query(`DROP INDEX ${s}.runs_quiet, ${s}.runs_wake, ${s}.jobs_run, ${s}.runs_open, ${s}.runs_subjects; ALTER TABLE ${s}.runs DROP COLUMN saved_ms, DROP COLUMN wake_ms, DROP COLUMN subjects; ALTER TABLE ${s}.schedules DROP COLUMN claimed_until; DROP TABLE ${s}.timers; DELETE FROM ${s}.migrations WHERE version >= 4`);
        // A delayed job queued before version 5, in the jobs table.
        await pool!.query(`INSERT INTO ${s}.jobs (id, kind, tenant_id, run_id, run_at, rank) VALUES ('later', 'wake', 't1', 'r1', (extract(epoch from clock_timestamp()) * 1000)::bigint + 3600000, 1)`);
        const reader = await pool!.connect();
        try {
          await reader.query('BEGIN');
          await reader.query(`SELECT count(*) FROM ${s}.runs`);
          // The upgrade needs a moment's exclusive lock: it gives up rather than queue every reader behind it.
          await expect(migrate(pool!, { schema, lockTimeoutMs: 200 })).rejects.toThrow(/lock timeout/);
        } finally {
          await reader.query('ROLLBACK');
          reader.release();
        }
        await migrate(pool!, { schema, lockTimeoutMs: 200 });
        const { rows } = await pool!.query(
          `SELECT c.relname AS name, i.indisvalid AS valid FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = $1 AND c.relname IN ('runs_quiet', 'runs_wake', 'jobs_run', 'runs_open', 'runs_subjects') ORDER BY 1`,
          [schema],
        );
        expect(rows).toEqual([{ name: 'jobs_run', valid: true }, { name: 'runs_open', valid: true }, { name: 'runs_quiet', valid: true }, { name: 'runs_subjects', valid: true }, { name: 'runs_wake', valid: true }]);
        expect((await pool!.query(`SELECT max(version)::int AS v FROM ${s}.migrations`)).rows).toEqual([{ v: 6 }]);
        // Version 5 moved the delayed job to timers (G-12).
        expect((await pool!.query(`SELECT id FROM ${s}.timers`)).rows).toEqual([{ id: 'later' }]);
        expect((await pool!.query(`SELECT count(*)::int AS n FROM ${s}.jobs`)).rows).toEqual([{ n: 0 }]);
      });

      it('dequeues in flat time with a million delayed jobs waiting, which sit apart from the due ones (G-12)', async () => {
        const schema = await fresh();
        const s = `"${schema}"`;
        const clock = { t: Date.parse('2026-03-02T10:00:00Z'), now() { return this.t; } };
        const q = postgresQueue(pool!, { schema, clock });
        // A million delays and approval deadlines, due over the next month.
        await pool!.query(
          `INSERT INTO ${s}.timers (id, kind, tenant_id, run_id, wait_id, run_at) SELECT 'd' || g, 'wake', 't' || (g % 500), 'r' || g, 'w' || g, $1::bigint + 60000 + g::bigint * 2500 FROM generate_series(1, 1000000) g`,
          [clock.t],
        );
        await pool!.query(`ANALYZE ${s}.timers`);
        // The due jobs came later, so their fair ranks are behind the delayed ones', as in production.
        await pool!.query(`UPDATE ${s}.queue_meta SET rank_floor = 2000000`);
        for (let i = 0; i < 200; i++) await q.enqueue({ kind: 'advance', tenantId: `t${i % 20}`, runId: `due${i}` });
        await q.enqueue({ kind: 'wake', tenantId: 't1', runId: 'soon', waitId: 'w' }, clock.t + 1000);
        const times: number[] = [];
        for (let i = 0; i < 50; i++) {
          const started = performance.now();
          const [j] = await q.dequeue({ limit: 1, leaseMs: 60_000, tenantCap: () => 5 });
          times.push(performance.now() - started);
          await q.ack(j);
        }
        times.sort((x, y) => x - y);
        const median = times[25];
        // Before G-12 the scan read every delayed row: a 79 ms median here, against under 1 ms now.
        expect(median < 15, `median dequeue ${median.toFixed(1)} ms`).toBe(true);
        // A timer comes due into the line, and delayed ones still count.
        clock.t += 2000;
        const leased = await q.dequeue({ limit: 500, leaseMs: 60_000 });
        expect(leased.some((j) => j.runId === 'soon')).toBe(true);
        expect((await q.stats()).delayed).toBe(1_000_000);
      }, 120_000);

      /** `n` schedules due at once for as many tenants, started by three workers together: how many each started, and how long it took. */
      async function scheduleBurst(n: number): Promise<{ s: string; counts: number[]; ms: number }> {
        const schema = await fresh();
        const s = `"${schema}"`;
        const clock = { t: Date.parse('2026-03-02T10:00:30Z'), now() { return this.t; } };
        const def = { id: 'wf_tick', schemaVersion: 1, name: 'tick', nodes: [{ id: 'start', type: 'trigger.schedule', settings: { cron: '0 * * * *', timezone: 'UTC' } }, { id: 'v', type: 'util.set', settings: { name: 'x', value: '1' } }], edges: [{ id: 'e1', from: 'start', to: 'v' }] };
        const workers = Array.from({ length: 3 }, () => createRuntime({ ...postgresAdapters(pool!, { clock, schema }), clock }));
        const { definitionHash } = await workers[0].activate(def, { tenantId: 't0' });
        // Every tenant's copy of the workflow, due at 10:00.
        await pool!.query(`INSERT INTO ${s}.definitions (tenant_id, hash, definition) SELECT 't' || g, $1, definition FROM ${s}.definitions, generate_series(1, $2::int) g WHERE tenant_id = 't0'`, [definitionHash, n - 1]);
        await pool!.query(
          `INSERT INTO ${s}.schedules (tenant_id, workflow_id, next_at, schedule)
           SELECT 't' || g, 'wf_tick', '2026-03-02T10:00:00Z', jsonb_build_object('tenantId', 't' || g, 'workflowId', 'wf_tick', 'definitionHash', $1::text, 'cron', '0 * * * *', 'timezone', 'UTC', 'missed', 'once', 'nextAt', '2026-03-02T10:00:00.000Z')
           FROM generate_series(1, $2::int) g`,
          [definitionHash, n - 1],
        );
        await pool!.query(`UPDATE ${s}.schedules SET next_at = '2026-03-02T10:00:00Z', schedule = jsonb_set(schedule, '{nextAt}', '"2026-03-02T10:00:00.000Z"') WHERE tenant_id = 't0'`);
        const started = performance.now();
        const counts = await Promise.all(workers.map((w) => w.runSchedules({ maxBatches: 1000 })));
        return { s, counts, ms: performance.now() - started };
      }

      it('starts schedules due at once each once, with three workers claiming them together (G-27)', async () => {
        const n = 1_000;
        const { s, counts } = await scheduleBurst(n);
        expect(counts.reduce((a, b) => a + b, 0)).toBe(n);
        expect((await pool!.query(`SELECT count(*)::int AS n FROM ${s}.runs`)).rows).toEqual([{ n }]);
        expect((await pool!.query(`SELECT count(DISTINCT tenant_id)::int AS n FROM ${s}.runs`)).rows).toEqual([{ n }]);
        expect((await pool!.query(`SELECT count(*)::int AS n FROM ${s}.schedules WHERE next_at = '2026-03-02T11:00:00Z' AND claimed_until IS NULL`)).rows).toEqual([{ n }]);
      }, 120_000);

      // Throughput depends on the machine, so it runs alone, in `npm run test:perf` (KW_PERF=1), not beside the other test files.
      it.runIf(process.env.KW_PERF === '1')('starts 10,000 schedules due at once within a minute, shared out among three workers (G-27, throughput)', async () => {
        const { s, counts, ms } = await scheduleBurst(10_000);
        expect(counts.reduce((a, b) => a + b, 0)).toBe(10_000);
        // Shared out, not one worker doing all of it.
        expect(counts.filter((c) => c > 0).length).toBeGreaterThan(1);
        expect((await pool!.query(`SELECT count(DISTINCT tenant_id)::int AS n FROM ${s}.runs`)).rows).toEqual([{ n: 10_000 }]);
        expect(ms < 60_000, `${Math.round(ms)} ms for 10,000 schedules`).toBe(true);
      }, 180_000);

      it('finds only the runs an app event matches, not every run waiting for its type (G-29)', async () => {
        const schema = await fresh();
        const s = postgresStorage(pool!, { schema });
        const base = { tenantId: 't1', workflowId: 'wf_a', version: 1, definitionHash: 'sha256:0', schemaVersion: 1, mode: 'production' as const, status: 'waiting' as const, input: {}, trigger: { nodeId: 'evt', type: 'trigger.event' }, queuedAt: new Date().toISOString(), activeMs: 0, steps: {} };
        const st = { next: null, data: {}, vars: {}, loops: [], executed: 0, attempt: 0 };
        for (let i = 0; i < 300; i++) {
          await s.createRun({ ...base, id: `run_w${i}`, waiting: { id: `w${i}`, nodeId: 'x', kind: 'event', since: base.queuedAt, event: { type: 'invoice.paid', matchKey: 'id', matchValue: String(i) } } }, st, [], 0);
        }
        const hit = await s.findEventWaits('t1', 'invoice.paid', { id: 42 });
        expect(hit.map((w) => w.runId)).toEqual(['run_w42']);
      });

      it('leases on the database’s clock when no clock is given, whatever the host’s clock says (G-03)', async () => {
        const schema = await fresh();
        const q = postgresQueue(pool!, { schema });
        await q.enqueue({ kind: 'advance', tenantId: 't1', runId: 'r1' });
        const [j] = await q.dequeue({ limit: 1, leaseMs: 60_000 });
        const { rows } = await pool!.query(`SELECT lease_until - (extract(epoch from clock_timestamp()) * 1000)::bigint AS left FROM "${schema}".jobs`);
        const left = Number((rows[0] as { left: string }).left);
        expect(left > 55_000 && left <= 60_000).toBe(true);
        expect(await q.extend(j, 60_000)).toBe(true);
      });

      it('rejects a schema name that isn’t a plain identifier', async () => {
        expect(() => SCHEMA_SQL('x"; DROP TABLE y; --')).toThrow(/Invalid Postgres schema name/);
      });

      it('never leases a job twice or past a cap with workers dequeuing at once (RUN-32, RUN-33)', async () => {
        const schema = await fresh();
        const q = postgresQueue(pool!, { schema });
        for (let i = 0; i < 20; i++) {
          await q.enqueue({ kind: 'advance', tenantId: 't1', runId: `a${i}` });
          await q.enqueue({ kind: 'advance', tenantId: 't2', runId: `b${i}`, workflowKey: 't2\u0000wf', workflowCap: 2 });
        }
        const batches = await Promise.all(Array.from({ length: 8 }, () => q.dequeue({ limit: 5, leaseMs: 60_000, tenantCap: () => 3 })));
        const got = batches.flat();
        expect(got.length).toBeGreaterThan(0);
        expect(new Set(got.map((j) => j.id)).size).toBe(got.length);
        expect(got.filter((j) => j.tenantId === 't1').length <= 3).toBe(true);
        expect(got.filter((j) => j.tenantId === 't2').length <= 2).toBe(true);
        expect((await q.stats()).leased).toBe(got.length);
      });

      it('creates one run for one idempotency key under concurrent deliveries (RUN-13)', async () => {
        const s = postgresStorage(pool!, { schema: await fresh() });
        const base = { tenantId: 't1', workflowId: 'wf_a', version: 1, definitionHash: 'sha256:0', schemaVersion: 1, mode: 'production' as const, status: 'queued' as const };
        const rest = { input: {}, trigger: { nodeId: 'evt', type: 'trigger.event' }, idempotencyKey: 'd1', queuedAt: new Date().toISOString(), activeMs: 0, steps: {} };
        const state = { next: null, data: {}, vars: {}, loops: [], executed: 0, attempt: 0 };
        const results = await Promise.all(Array.from({ length: 6 }, (_, i) => s.createRun({ ...base, ...rest, id: `run_c${i}` }, state, [], 60_000)));
        expect(results.filter((r) => r.created)).toHaveLength(1);
        expect(new Set(results.map((r) => r.run.id)).size).toBe(1);
      });

      it('saves run data holding U+0000, which jsonb refuses, as U+FFFD', async () => {
        // Regression: a NUL in a step's output made every save fail, and the job retried for ever.
        const s = postgresStorage(pool!, { schema: await fresh() });
        const run = { id: 'run_nul', tenantId: 't1', workflowId: 'wf_a', version: 1, definitionHash: 'sha256:0', schemaVersion: 1, mode: 'production' as const, status: 'queued' as const, input: { text: 'a\u0000b' }, trigger: { nodeId: 'evt', type: 'trigger.event' }, queuedAt: new Date().toISOString(), activeMs: 0, steps: {} };
        await s.createRun(run, { next: null, data: { x: 'c\u0000d' }, vars: {}, loops: [], executed: 0, attempt: 0 }, [], 0);
        const got = (await s.getRun('t1', 'run_nul'))!;
        expect(got.run.input).toEqual({ text: 'a\uFFFDb' });
        expect(await s.getBlob('t1', await s.putBlob('t1', 'run_nul', 'e\u0000f'))).toBe('e\uFFFDf');
      });

      it('runs a workflow end to end, through a delay and an approval', async () => {
        const schema = await fresh();
        const clock = { t: Date.parse('2026-03-02T10:00:00Z'), now() { return this.t; } };
        let token = '';
        const runtime = createRuntime({ storage: postgresStorage(pool!, { clock, schema }), queue: postgresQueue(pool!, { clock, schema }), clock, deliverApproval: (d) => void (token = d.to[0].token) });
        const def = {
          id: 'wf_pg', schemaVersion: 1, name: 'pg',
          nodes: [
            { id: 'start', type: 'trigger.manual', settings: {} },
            { id: 'wait', type: 'logic.delay', settings: { amount: 2, unit: 'days' } },
            { id: 'ok', type: 'approval.request', settings: { approver: 'a@b.c' } },
            { id: 'v', type: 'util.set', settings: { name: 'd', value: '{{ok.decision}}' } },
          ],
          edges: [
            { id: 'e1', from: 'start', to: 'wait' },
            { id: 'e2', from: 'wait', to: 'ok' },
            { id: 'e3', from: 'ok', to: 'v', port: 'approved' },
          ],
        };
        const r = await runtime.start(def, {}, { tenantId: 't1' });
        await runtime.drain();
        expect((await runtime.get('t1', r.id))!.status).toBe('waiting');
        clock.t += 2 * 86_400_000 + 1;
        await runtime.drain();
        await new Promise((res) => setTimeout(res, 0));
        await runtime.resumeWait(token, { decision: 'approved', by: 'a@b.c' });
        await runtime.drain();
        const done = (await runtime.get('t1', r.id))!;
        expect(done.status).toBe('succeeded');
        expect(done.steps.v.output).toEqual({ name: 'd', value: 'approved' });
      });

      it('finds parallel branches’ waits — two approvals and an app event at once — by token and by event (FLW-14)', async () => {
        const schema = await fresh();
        const clock = { t: Date.parse('2026-03-02T10:00:00Z'), now() { return this.t; } };
        const tokens: Record<string, string> = {};
        const runtime = createRuntime({ storage: postgresStorage(pool!, { clock, schema }), queue: postgresQueue(pool!, { clock, schema }), clock, deliverApproval: (d) => void (tokens[d.nodeId] = d.to[0].token) });
        const def = {
          id: 'wf_par', schemaVersion: 1, name: 'par',
          nodes: [
            { id: 'start', type: 'trigger.manual', settings: {} },
            { id: 'okA', type: 'approval.request', settings: { approver: 'a' } },
            { id: 'okB', type: 'approval.request', settings: { approver: 'b' } },
            { id: 'paid', type: 'logic.waitForEvent', settings: { event: 'invoice.paid', matchKey: 'id', matchValue: '7', timeout: 1, unit: 'days' } },
            { id: 'all3', type: 'logic.merge', settings: { mode: 'all' } },
          ],
          edges: [
            { id: 'e1', from: 'start', to: 'okA' },
            { id: 'e2', from: 'start', to: 'okB' },
            { id: 'e3', from: 'start', to: 'paid' },
            { id: 'e4', from: 'okA', to: 'all3', port: 'approved' },
            { id: 'e5', from: 'okB', to: 'all3', port: 'approved' },
            { id: 'e6', from: 'paid', to: 'all3', port: 'received' },
          ],
        };
        const r = await runtime.start(def, {}, { tenantId: 't1' });
        await runtime.drain();
        await new Promise((res) => setTimeout(res, 0));
        expect((await runtime.get('t1', r.id))!.waits).toHaveLength(3);
        await runtime.resumeWait(tokens.okB, { decision: 'approved', by: 'b' });
        expect((await runtime.emit('invoice.paid', { id: '7' }, { tenantId: 't1' })).resumed).toEqual([r.id]);
        await runtime.resumeWait(tokens.okA, { decision: 'approved', by: 'a' });
        await runtime.drain();
        const done = (await runtime.get('t1', r.id))!;
        expect(done.status).toBe('succeeded');
        expect((done.steps.all3.output as { joined: string[] }).joined.sort()).toEqual(['okA', 'okB', 'paid']);
        // A used token finds nothing any more.
        expect(await postgresStorage(pool!, { schema }).findTokenWait('sha256-of-nothing')).toBeNull();
      });

      it('counts for throttles and debounce across instances, and orders jobs by priority within bounds (RUN-35)', async () => {
        const schema = await fresh();
        const clock = { t: Date.parse('2026-03-02T10:00:00Z'), now() { return this.t; } };
        const a = postgresStorage(pool!, { schema, clock });
        const b = postgresStorage(pool!, { schema, clock });
        const results = await Promise.all(Array.from({ length: 10 }, (_, i) => (i % 2 ? a : b).bump!('t1\u0001throttle\u0001wf', 1, 60_000)));
        expect(results.sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        expect(await a.bump!('t1\u0001throttle\u0001wf', 0, 60_000)).toBe(10);
        clock.t += 60_001;
        expect(await b.bump!('t1\u0001throttle\u0001wf', 1, 60_000)).toBe(1);
        await a.bump!('t2\u0001debounce\u0001wf', 1, 60_000);
        await a.deleteTenant!('t1');
        const { rows } = await pool!.query(`SELECT key FROM "${schema}".flow_counters`);
        expect(rows.map((r: { key: string }) => r.key.split('\u0001')[0])).toEqual(['t2']);

        const q = postgresQueue(pool!, { schema, clock });
        for (let i = 0; i < 3; i++) await q.enqueue({ kind: 'advance', tenantId: 't1', runId: `n${i}` });
        await q.enqueue({ kind: 'advance', tenantId: 't1', runId: 'hi', priority: 1 });
        await q.enqueue({ kind: 'advance', tenantId: 't1', runId: 'lo', priority: -1 });
        await q.enqueue({ kind: 'advance', tenantId: 't1', runId: 'n3' });
        const got = await q.dequeue({ limit: 6, leaseMs: 60_000 });
        expect(got.map((j) => j.runId)).toEqual(['hi', 'n0', 'n1', 'n2', 'n3', 'lo']);
        expect(got[0].priority).toBe(1);
      });

      it('limits inbound requests per tenant across instances, and deleting the tenant clears its counts (TRU-11)', async () => {
        const schema = await fresh();
        const clock = { t: Date.parse('2026-03-02T10:00:10Z'), now() { return this.t; } };
        const a = postgresInboundLimiter(pool!, { schema, clock, perMinute: 2 });
        const b = postgresInboundLimiter(pool!, { schema, clock, perMinute: 2 });
        expect(await a({ tenantId: 't1', kind: 'webhook' })).toBe(true);
        expect(await b({ tenantId: 't1', kind: 'webhook' })).toBe(true);
        expect(await a({ tenantId: 't1', kind: 'webhook' })).toEqual({ allowed: false, retryAfterSeconds: 50 });
        expect(await b({ tenantId: 't2', kind: 'webhook' })).toBe(true);
        await postgresStorage(pool!, { schema }).deleteTenant!('t1');
        const { rows } = await pool!.query(`SELECT key FROM "${schema}".inbound_counts`);
        expect(rows.map((r: { key: string }) => r.key.split('\u0001')[0])).toEqual(['t2']);
      });

      it('keeps the runtime’s NUL-separated workflow keys intact', async () => {
        const q = postgresQueue(pool!, { schema: await fresh() });
        await q.enqueue({ kind: 'advance', tenantId: 't1', runId: 'r1', workflowKey: 't1\u0000wf\\0', workflowCap: 1 });
        const [j] = await q.dequeue({ limit: 1, leaseMs: 1000 });
        expect(j.workflowKey).toBe('t1\u0000wf\\0');
      });
    });
  });
}
