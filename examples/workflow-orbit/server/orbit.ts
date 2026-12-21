/**
 * Orbit's backend: its data, and the workflow runtime on Postgres. The web
 * process (`host.ts`) and the worker (`worker.ts`) each build one of these
 * on the same database; only the worker calls `runtime.work()`.
 *
 * Plain functions, no HTTP: `http.ts` puts them behind routes, and the tests
 * call both.
 */
import type { Pool } from 'pg';
import { createRuntime, createWebhookHandler, QuotaError, type Clock, type CredentialsAdapter, type RunRecord } from '@kraftwizard/workflow-core';
import { migrate as migrateDatabase, postgresAdapters } from '@kraftwizard/workflow-core/postgres';
import { migrateOrbit, orbitData, STAGES } from './db';
import { orbitHandlers } from './handlers';
import { registry } from './steps';
import { SUPPORT_REQUEST, WORKFLOWS } from './workflows';

/** The development secret for the support form's webhook; set ORBIT_WEBHOOK_SECRET in production. */
export const DEV_WEBHOOK_SECRET = 'whsec_b3JiaXQtZGV2ZWxvcG1lbnQtd2ViaG9vay1zZWNyZXQ=';

/** Orbit's plans: how many runs an account may start each month. */
export const PLANS: Record<string, { name: string; runsPerMonth: number }> = {
  acme: { name: 'Orbit Pro', runsPerMonth: 1000 },
  // Used up, to show a refused start.
  initech: { name: 'Orbit Starter', runsPerMonth: 0 },
};

export interface OrbitOptions {
  pool: Pool;
  /** The runtime's schema. */
  schema?: string;
  /** Orbit's own tables. */
  orbitSchema?: string;
  clock?: Clock;
}

/** Thrown for a deal the account doesn't have, or a stage Orbit doesn't know. */
export class NotFoundError extends Error {}

export async function createOrbit(o: OrbitOptions) {
  const schema = o.schema ?? 'kraftwizard';
  const now = () => new Date(o.clock?.now() ?? Date.now());
  // Both are safe on every start, in every process.
  await migrateDatabase(o.pool, { schema });
  await migrateOrbit(o.pool, o.orbitSchema ?? 'orbit', now);
  const data = orbitData(o.pool, o.orbitSchema ?? 'orbit', now);

  const secret = process.env.ORBIT_WEBHOOK_SECRET ?? DEV_WEBHOOK_SECRET;
  const credentials: CredentialsAdapter = {
    // The webhook trigger reads `webhook:<workflowId>`; in production, from your secret store, per account.
    async secret(_tenantId, name) {
      return name === `webhook:${SUPPORT_REQUEST}` ? secret : undefined;
    },
    async connection() {
      return undefined;
    },
  };

  const { storage, queue } = postgresAdapters(o.pool, { schema, clock: o.clock });
  const runtime = createRuntime({
    storage,
    queue,
    credentials,
    registry,
    clock: o.clock,
    // Only the worker runs steps, but every process can carry the handlers.
    handlers: orbitHandlers(data),
    // Asked before every run is queued — Orbit's own starts, webhook deliveries, events and schedule ticks alike.
    beforeStart: async ({ tenantId, workflowId, mode, source }) => {
      if (mode !== 'production') return;
      const plan = PLANS[tenantId];
      // Only new work is refused; a replay or an error path of a run already counted goes ahead.
      const fresh = source !== 'replay' && source !== 'rerun' && source !== 'errorPath' && source !== 'subworkflow';
      if (fresh && (!plan || (await data.runsThisMonth(tenantId)) >= plan.runsPerMonth)) throw new QuotaError('This month’s automation runs are used up');
      // The meter's reservation rides on the run and every one of its events, schedule ticks included.
      return { hostRef: await data.reserveRun(tenantId, workflowId, source) };
    },
    tenantConcurrency: 5,
  });
  const webhook = createWebhookHandler({ runtime, storage, credentials, clock: o.clock });

  return {
    runtime,
    data,
    webhook,

    /** Turns every account's automations on: their schedule, event listener and webhook route. */
    async seed() {
      for (const tenantId of Object.keys(PLANS)) for (const make of WORKFLOWS) await runtime.activate(make(), { tenantId, by: 'orbit-setup' });
    },

    /** Moves a deal and tells the workflows: Orbit's event starts every active one listening for it. */
    async moveDeal(tenantId: string, dealId: string, stage: string): Promise<{ started: RunRecord[]; refused?: string }> {
      if (!STAGES.includes(stage)) throw new NotFoundError(`No stage ${stage}`);
      const moved = await data.moveDeal(tenantId, dealId, stage);
      if (!moved) throw new NotFoundError(`No deal ${dealId}`);
      const { deal, from } = moved;
      try {
        const { started } = await runtime.emit('deal.stageChanged', { dealId: deal.id, title: deal.title, from, to: deal.stage, amount: deal.amount, owner: deal.owner }, { tenantId });
        return { started };
      } catch (err) {
        // The deal moved either way; the plan only stops the automations.
        if (err instanceof QuotaError) return { started: [], refused: err.message };
        throw err;
      }
    },

    async runs(tenantId: string): Promise<RunRecord[]> {
      return (await runtime.list(tenantId, {}, { limit: 20 })).items;
    },
  };
}

export type Orbit = Awaited<ReturnType<typeof createOrbit>>;
