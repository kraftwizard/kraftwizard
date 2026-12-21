/**
 * Orbit's own tables: deals, tickets, the activity feed and the run meter.
 * They sit next to the runtime's schema in the same database, but the
 * runtime never reads them; Orbit's steps and pages do.
 */
import type { Pool } from 'pg';

export interface Deal {
  id: string;
  title: string;
  stage: string;
  amount: number;
  owner: string;
  updatedAt: string;
}

export interface Ticket {
  id: string;
  queue: string;
  priority: string;
  subject: string;
  runId: string;
  at: string;
}

export interface Activity {
  id: string;
  channel: string;
  message: string;
  runId: string;
  at: string;
}

export const STAGES = ['Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'];

const DAY = 86_400_000;
/** What each account starts with: how long ago each deal last moved, in days. */
const SEED: Record<string, Array<Omit<Deal, 'updatedAt'> & { daysAgo: number }>> = {
  acme: [
    { id: 'deal_1', title: 'Northwind Labs — onboarding', stage: 'Proposal', amount: 24000, owner: 'Daniel Okafor', daysAgo: 20 },
    { id: 'deal_2', title: 'Globex renewal', stage: 'Negotiation', amount: 12000, owner: 'Priya Shah', daysAgo: 2 },
    { id: 'deal_3', title: 'Initech pilot <beta>', stage: 'Qualified', amount: 8000, owner: 'Daniel Okafor', daysAgo: 30 },
  ],
  initech: [{ id: 'deal_1', title: 'Hooli expansion', stage: 'Proposal', amount: 5000, owner: 'Peter Gibbons', daysAgo: 1 }],
};

function ident(schema: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error(`Not a plain schema name: ${schema}`);
  return `"${schema}"`;
}

/** Creates Orbit's tables and seeds each account, once; every process can call it on start. */
export async function migrateOrbit(pool: Pool, schema: string, now: () => Date): Promise<void> {
  const s = ident(schema);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Processes starting together take turns.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`orbit-migrate:${schema}`]);
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${s}`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS ${s}.deals (tenant_id text NOT NULL, id text NOT NULL, title text NOT NULL, stage text NOT NULL, amount integer NOT NULL, owner text NOT NULL, updated_at timestamptz NOT NULL, PRIMARY KEY (tenant_id, id));
      CREATE TABLE IF NOT EXISTS ${s}.tickets (tenant_id text NOT NULL, id bigserial PRIMARY KEY, queue text NOT NULL, priority text NOT NULL, subject text NOT NULL, run_id text NOT NULL, idempotency_key text NOT NULL UNIQUE, at timestamptz NOT NULL);
      CREATE TABLE IF NOT EXISTS ${s}.activity (tenant_id text NOT NULL, id bigserial PRIMARY KEY, channel text NOT NULL, message text NOT NULL, run_id text NOT NULL, idempotency_key text NOT NULL UNIQUE, at timestamptz NOT NULL);
      CREATE TABLE IF NOT EXISTS ${s}.usage (tenant_id text NOT NULL, id bigserial PRIMARY KEY, workflow_id text NOT NULL, source text NOT NULL, at timestamptz NOT NULL);
    `);
    for (const [tenantId, deals] of Object.entries(SEED)) {
      for (const d of deals) {
        await client.query(`INSERT INTO ${s}.deals VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`, [
          tenantId,
          d.id,
          d.title,
          d.stage,
          d.amount,
          d.owner,
          new Date(now().getTime() - d.daysAgo * DAY),
        ]);
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

const iso = (v: unknown) => new Date(v as string).toISOString();
const deal = (r: Record<string, unknown>): Deal => ({
  id: String(r.id),
  title: String(r.title),
  stage: String(r.stage),
  amount: Number(r.amount),
  owner: String(r.owner),
  updatedAt: iso(r.updated_at),
});

/** Orbit's data, per account. Every query names the tenant. */
export function orbitData(pool: Pool, schema: string, now: () => Date) {
  const s = ident(schema);
  return {
    async deals(tenantId: string): Promise<Deal[]> {
      const { rows } = await pool.query(`SELECT * FROM ${s}.deals WHERE tenant_id = $1 ORDER BY id`, [tenantId]);
      return rows.map(deal);
    },

    /** Moves a deal; null when the account has no such deal. */
    async moveDeal(tenantId: string, id: string, stage: string): Promise<{ deal: Deal; from: string } | null> {
      const { rows } = await pool.query(
        `UPDATE ${s}.deals d SET stage = $3, updated_at = $4 FROM (SELECT stage FROM ${s}.deals WHERE tenant_id = $1 AND id = $2 FOR UPDATE) old
         WHERE d.tenant_id = $1 AND d.id = $2 RETURNING d.*, old.stage AS from_stage`,
        [tenantId, id, stage, now()]
      );
      return rows[0] ? { deal: deal(rows[0]), from: String(rows[0].from_stage) } : null;
    },

    async stalled(tenantId: string, days: number): Promise<Deal[]> {
      const { rows } = await pool.query(`SELECT * FROM ${s}.deals WHERE tenant_id = $1 AND stage NOT IN ('Won', 'Lost') AND updated_at <= $2 ORDER BY updated_at`, [
        tenantId,
        new Date(now().getTime() - days * DAY),
      ]);
      return rows.map(deal);
    },

    /** Opens a ticket, once per idempotency key: a retried step finds the ticket it opened. */
    async createTicket(tenantId: string, t: { queue: string; priority: string; subject: string; runId: string; idempotencyKey: string }): Promise<Ticket> {
      await pool.query(`INSERT INTO ${s}.tickets (tenant_id, queue, priority, subject, run_id, idempotency_key, at) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (idempotency_key) DO NOTHING`, [
        tenantId,
        t.queue,
        t.priority,
        t.subject,
        t.runId,
        t.idempotencyKey,
        now(),
      ]);
      const { rows } = await pool.query(`SELECT * FROM ${s}.tickets WHERE idempotency_key = $1 AND tenant_id = $2`, [t.idempotencyKey, tenantId]);
      const r = rows[0];
      return { id: `T-${r.id}`, queue: r.queue, priority: r.priority, subject: r.subject, runId: r.run_id, at: iso(r.at) };
    },

    async tickets(tenantId: string): Promise<Ticket[]> {
      const { rows } = await pool.query(`SELECT * FROM ${s}.tickets WHERE tenant_id = $1 ORDER BY id DESC LIMIT 50`, [tenantId]);
      return rows.map((r) => ({ id: `T-${r.id}`, queue: r.queue, priority: r.priority, subject: r.subject, runId: r.run_id, at: iso(r.at) }));
    },

    async postActivity(tenantId: string, a: { channel: string; message: string; runId: string; idempotencyKey: string }): Promise<string> {
      await pool.query(`INSERT INTO ${s}.activity (tenant_id, channel, message, run_id, idempotency_key, at) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (idempotency_key) DO NOTHING`, [
        tenantId,
        a.channel,
        a.message,
        a.runId,
        a.idempotencyKey,
        now(),
      ]);
      const { rows } = await pool.query(`SELECT id FROM ${s}.activity WHERE idempotency_key = $1 AND tenant_id = $2`, [a.idempotencyKey, tenantId]);
      return `act_${rows[0].id}`;
    },

    async activity(tenantId: string): Promise<Activity[]> {
      const { rows } = await pool.query(`SELECT * FROM ${s}.activity WHERE tenant_id = $1 ORDER BY id DESC LIMIT 50`, [tenantId]);
      return rows.map((r) => ({ id: `act_${r.id}`, channel: r.channel, message: r.message, runId: r.run_id, at: iso(r.at) }));
    },

    /** Meters a run about to start: its reservation's ID becomes the run's hostRef. */
    async reserveRun(tenantId: string, workflowId: string, source: string): Promise<string> {
      const { rows } = await pool.query(`INSERT INTO ${s}.usage (tenant_id, workflow_id, source, at) VALUES ($1, $2, $3, $4) RETURNING id`, [tenantId, workflowId, source, now()]);
      return `usage_${rows[0].id}`;
    },

    async runsThisMonth(tenantId: string): Promise<number> {
      const n = now();
      const { rows } = await pool.query(`SELECT count(*)::int AS n FROM ${s}.usage WHERE tenant_id = $1 AND at >= $2`, [tenantId, new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), 1))]);
      return Number(rows[0].n);
    },
  };
}

export type OrbitData = ReturnType<typeof orbitData>;
