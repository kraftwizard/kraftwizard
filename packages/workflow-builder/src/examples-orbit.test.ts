// @vitest-environment node
/**
 * Example (a), Orbit CRM (DEV-10): a web process and a worker on Postgres.
 * Its backend is bundled with the example's own build script — the one
 * `npm run dev` runs — and driven here in Node, on a real database:
 * `KW_PG_URL` if set, otherwise a throwaway cluster from the local
 * PostgreSQL install. Each test gets its own schemas.
 *
 * Two backends on one database stand for the two processes: the web one
 * starts runs and never runs a step; the worker drains the queue.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import pg from 'pg';
import { signWebhook, type RunEvent, type RunRecord } from '@kraftwizard/workflow-core';

const run = promisify(execFile);
const SDK = resolve(import.meta.dirname, '../../..');
const ORBIT = join(SDK, 'examples/workflow-orbit');
const url = process.env.KW_PG_URL;

/** The directory holding initdb and pg_ctl, as the workflow-core Postgres tests find it. */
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

interface Deal {
  id: string;
  title: string;
  stage: string;
}
interface Orbit {
  runtime: {
    drain(o?: { schedules?: boolean }): Promise<number>;
    get(tenantId: string, runId: string): Promise<RunRecord | null>;
    events(tenantId: string, runId: string): Promise<RunEvent[]>;
  };
  data: {
    deals(tenantId: string): Promise<Deal[]>;
    tickets(tenantId: string): Promise<Array<{ id: string; queue: string; subject: string; runId: string }>>;
    activity(tenantId: string): Promise<Array<{ channel: string; message: string; runId: string }>>;
  };
  seed(): Promise<void>;
  moveDeal(tenantId: string, dealId: string, stage: string): Promise<{ started: RunRecord[]; refused?: string }>;
  runs(tenantId: string): Promise<RunRecord[]>;
}
interface Backend {
  createOrbit(o: { pool: pg.Pool; schema: string; orbitSchema: string; clock: { now(): number } }): Promise<Orbit>;
  createHandler(orbit: Orbit): (req: unknown, res: unknown) => Promise<void>;
  NotFoundError: new (message: string) => Error;
  DEV_WEBHOOK_SECRET: string;
  SUPPORT_REQUEST: string;
  STALLED_DIGEST: string;
}

class Clock {
  constructor(public t: number) {}
  now() {
    return this.t;
  }
}

// CI sets KW_REQUIRE_PG=1, so a missing database fails the run instead of skipping it (G-11).
if (!url && !bin && process.env.KW_REQUIRE_PG === '1') {
  describe('Orbit CRM example', () => {
    it('needs a database: set KW_PG_URL or install PostgreSQL', () => {
      throw new Error('KW_REQUIRE_PG=1, but there is no KW_PG_URL and no local PostgreSQL');
    });
  });
} else if (!url && !bin) {
  describe.skip('Orbit CRM example: skipped, set KW_PG_URL or install PostgreSQL (no initdb found)', () => {
    it('needs a database', async () => {});
  });
} else {
  describe('the Orbit CRM example on Postgres (DEV-10)', () => {
    let pool: pg.Pool;
    let dir: string | undefined;
    let backend: Backend;
    const out = join(ORBIT, '.build', `test-${process.pid}`);
    const schemas: string[] = [];

    beforeAll(async () => {
      // The example's own build, as `npm run dev` and `npm run build` use it.
      const { buildOrbit } = (await import(/* @vite-ignore */ pathToFileURL(join(ORBIT, 'scripts/build.mjs')).href)) as {
        buildOrbit(entries: string[], outdir: string, o: { sourcemap: boolean }): Promise<Record<string, string>>;
      };
      const built = await buildOrbit(['index'], out, { sourcemap: false });
      backend = (await import(/* @vite-ignore */ pathToFileURL(built.index).href)) as Backend;

      if (url) {
        pool = new pg.Pool({ connectionString: url, max: 10 });
        return;
      }
      // A unix socket path is capped at 103 bytes on macOS, so fall back to /tmp when TMPDIR is long.
      dir = mkdtempSync(join(tmpdir().length > 60 && existsSync('/tmp') ? '/tmp' : tmpdir(), 'kworbit-'));
      const env = { ...process.env, LC_ALL: 'C' };
      await run(join(bin!, 'initdb'), ['-D', join(dir, 'data'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--no-locale', '--no-sync'], { env });
      try {
        await run(join(bin!, 'pg_ctl'), ['-D', join(dir, 'data'), '-l', join(dir, 'log'), '-w', '-o', `-p 5432 -k '${dir}' -c listen_addresses='' -c fsync=off`, 'start'], { env });
      } catch (e) {
        throw new Error(`Couldn’t start a throwaway Postgres: ${existsSync(join(dir, 'log')) ? readFileSync(join(dir, 'log'), 'utf8') : String(e)}`);
      }
      pool = new pg.Pool({ host: dir, port: 5432, user: 'postgres', database: 'postgres', max: 10 });
    }, 120_000);

    afterAll(async () => {
      if (pool && url) for (const s of schemas) await pool.query(`DROP SCHEMA IF EXISTS "${s}" CASCADE`);
      await pool?.end();
      if (dir) {
        await run(join(bin!, 'pg_ctl'), ['-D', join(dir, 'data'), '-m', 'immediate', '-w', 'stop'], { env: { ...process.env, LC_ALL: 'C' } }).catch(() => undefined);
        rmSync(dir, { recursive: true, force: true });
      }
      rmSync(out, { recursive: true, force: true });
    }, 60_000);

    let n = 0;
    /** The web process and a worker, on fresh schemas of the same database, with Orbit's accounts seeded. */
    async function processes(start: string) {
      const id = `${process.pid}_${++n}`;
      const o = { pool, schema: `kw_orbit_${id}`, orbitSchema: `orbit_${id}`, clock: new Clock(Date.parse(start)) };
      schemas.push(o.schema, o.orbitSchema);
      const web = await backend.createOrbit(o);
      await web.seed();
      const worker = await backend.createOrbit(o);
      return { web, worker, clock: o.clock };
    }

    it('moves a deal: the web process emits Orbit’s event and the worker runs the steps, metered through beforeStart', async () => {
      const { web, worker } = await processes('2026-11-03T14:00:00Z');

      const { started } = await web.moveDeal('acme', 'deal_1', 'Won');
      expect(started).toHaveLength(1);
      expect(started[0]).toMatchObject({ workflowId: 'wf_deal_won', status: 'queued', hostRef: expect.stringMatching(/^usage_\d+$/) });
      // The web process runs no steps.
      expect(await web.data.tickets('acme')).toEqual([]);

      await worker.runtime.drain();
      const done = await web.runtime.get('acme', started[0].id);
      expect(done).toMatchObject({ status: 'succeeded', hostRef: started[0].hostRef });
      expect(await web.data.tickets('acme')).toEqual([expect.objectContaining({ id: 'T-1', queue: 'Onboarding', subject: 'Kick-off call: Northwind Labs — onboarding', runId: started[0].id })]);
      expect(await web.data.activity('acme')).toEqual([expect.objectContaining({ channel: '#orbit-wins', message: 'Won: Northwind Labs — onboarding (€24000), kick-off T-1' })]);
      // The meter's reservation is on every event of the run, run.queued first.
      const events = await web.runtime.events('acme', started[0].id);
      expect(events[0].type).toBe('run.queued');
      expect(events.filter((e) => e.hostRef !== started[0].hostRef)).toEqual([]);

      // Any other stage ends at the If: no ticket.
      const other = await web.moveDeal('acme', 'deal_2', 'Proposal');
      await worker.runtime.drain();
      expect((await web.runtime.get('acme', other.started[0].id))?.status).toBe('succeeded');
      expect(await web.data.tickets('acme')).toHaveLength(1);

      // Another account's deal isn't there, and a plan that's used up moves the deal but starts nothing.
      await expect(web.moveDeal('initech', 'deal_3', 'Won')).rejects.toBeInstanceOf(backend.NotFoundError);
      expect(await web.moveDeal('initech', 'deal_1', 'Won')).toEqual({ started: [], refused: 'This month’s automation runs are used up' });
      expect((await web.data.deals('initech'))[0]).toMatchObject({ id: 'deal_1', stage: 'Won' });
      expect(await web.runs('initech')).toEqual([]);
    });

    it('posts the stalled-deals digest once per weekday tick, however many processes check the schedule', async () => {
      // Monday 2 November, a minute before 09:00 in London (GMT).
      const { web, worker, clock } = await processes('2026-11-02T08:59:00Z');
      expect(await worker.runtime.drain({ schedules: true })).toBe(0);

      clock.t = Date.parse('2026-11-02T09:00:05Z');
      await Promise.all([worker.runtime.drain({ schedules: true }), web.runtime.drain({ schedules: true })]);
      await worker.runtime.drain({ schedules: true });

      const runs = (await web.runs('acme')).filter((r) => r.workflowId === backend.STALLED_DIGEST);
      expect(runs).toHaveLength(1);
      expect(runs[0]).toMatchObject({ status: 'succeeded', trigger: { type: 'trigger.schedule' }, hostRef: expect.stringMatching(/^usage_\d+$/) });
      expect(await web.data.activity('acme')).toEqual([expect.objectContaining({ channel: '#sales', message: 'Stalled deals this morning (2): Initech pilot <beta>, Northwind Labs — onboarding' })]);
      // Initech's tick was refused by its plan, and simply passed.
      expect(await web.runs('initech')).toEqual([]);
    });

    describe('over HTTP', () => {
      let server: Server;
      let base: string;
      let web: Orbit;
      let worker: Orbit;
      let clock: Clock;

      beforeAll(async () => {
        ({ web, worker, clock } = await processes('2026-11-04T10:00:00Z'));
        const handle = backend.createHandler(web);
        server = createServer((req, res) => void handle(req, res));
        await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      });
      afterAll(() => new Promise<void>((done) => server.close(() => done())));

      const as = (user: string) => ({ cookie: `orbit_user=${encodeURIComponent(user)}` });
      async function deliver(tenant: string, body: string, o: { id?: string; secret?: string } = {}) {
        const id = o.id ?? `msg_${Math.random().toString(36).slice(2)}`;
        const timestamp = Math.floor(clock.now() / 1000);
        const signature = await signWebhook(o.secret ?? backend.DEV_WEBHOOK_SECRET, id, timestamp, body);
        return fetch(`${base}/hooks/${tenant}/${backend.SUPPORT_REQUEST}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': String(timestamp), 'webhook-signature': signature },
          body,
        });
      }

      it('takes the support form’s signed webhook through expressWebhook', async () => {
        const body = JSON.stringify({ company: 'Northwind Labs', message: 'The invoices page is blank' });
        const accepted = await deliver('acme', body, { id: 'msg_1' });
        expect(accepted.status).toBe(202);
        const { runId } = (await accepted.json()) as { runId: string };
        // The same delivery again starts nothing; a bad signature, an unknown route and a used-up plan are refused.
        expect((await deliver('acme', body, { id: 'msg_1' })).status).toBe(200);
        expect((await deliver('acme', body, { secret: 'whsec_d3Jvbmc=' })).status).toBe(401);
        expect((await fetch(`${base}/hooks/acme/wf_nothing`, { method: 'POST', body })).status).toBe(404);
        expect((await deliver('initech', body)).status).toBe(429);

        await worker.runtime.drain();
        expect((await web.runtime.get('acme', runId))?.status).toBe('succeeded');
        expect((await web.data.tickets('acme'))[0]).toMatchObject({ queue: 'Support', subject: 'Northwind Labs asked for help: The invoices page is blank', runId });
      });

      it('checks the person’s role on every route, and takes the account from the session', async () => {
        expect((await fetch(`${base}/api/runs`, { headers: as('sam@acme.example') })).status).toBe(403);
        const forbidden = await fetch(`${base}/deals/deal_2/stage`, { method: 'POST', headers: { ...as('sam@acme.example'), 'content-type': 'application/x-www-form-urlencoded' }, body: 'stage=Won' });
        expect(forbidden.status).toBe(403);
        expect((await web.data.deals('acme')).find((d) => d.id === 'deal_2')?.stage).toBe('Negotiation');

        const moved = await fetch(`${base}/deals/deal_2/stage`, {
          method: 'POST',
          headers: { ...as('dana@acme.example'), accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
          body: 'stage=Won',
        });
        expect(moved.status).toBe(200);
        const { started } = (await moved.json()) as { started: string[] };
        expect(started).toHaveLength(1);
        // A browser's form post is sent back to the page.
        const form = await fetch(`${base}/deals/deal_1/stage`, {
          method: 'POST',
          redirect: 'manual',
          headers: { ...as('dana@acme.example'), 'content-type': 'application/x-www-form-urlencoded' },
          body: 'stage=Lost',
        });
        expect([form.status, form.headers.get('location')]).toEqual([303, expect.stringContaining('/?notice=')]);

        const acme = (await (await fetch(`${base}/api/runs`, { headers: as('dana@acme.example') })).json()) as { runs: RunRecord[] };
        expect(acme.runs.map((r) => r.id)).toContain(started[0]);
        const initech = (await (await fetch(`${base}/api/runs`, { headers: as('peter@initech.example') })).json()) as { runs: RunRecord[] };
        expect(initech.runs).toEqual([]);

        // The page escapes what it shows, and hides runs from a role that can't see them.
        const page = await (await fetch(`${base}/`, { headers: as('sam@acme.example') })).text();
        expect(page).toContain('Initech pilot &lt;beta&gt;');
        expect(page).not.toContain('<beta>');
        expect(page).toContain('Your role can’t see automation runs.');
        expect(page).not.toContain('<form method="post" action="/deals/');
      });
    });
  });
}
