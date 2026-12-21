/**
 * A worker for the kill-the-worker test: runs jobs on Postgres and
 * kills its own process at the point `KW_CRASH` names — inside a step, or
 * just after a save commits — as a crash, a deploy or an OOM kill would.
 * Each step it runs is appended to `KW_CALLS`.
 */
import { appendFileSync } from 'node:fs';
import pg from 'pg';
import { createRuntime } from '../runtime/engine';
import type { StepContext } from '../runtime/types';
import { postgresAdapters, postgresQueue, postgresStorage } from './index';

const env = process.env;
const pool = new pg.Pool({ host: env.KW_PG_HOST, port: Number(env.KW_PG_PORT), user: env.KW_PG_USER, database: env.KW_PG_DATABASE, connectionString: env.KW_PG_URL || undefined, max: 2 });
const schema = env.KW_PG_SCHEMA!;
const pair = env.KW_OUTBOX === '1' ? postgresAdapters(pool, { schema }) : { storage: postgresStorage(pool, { schema }), queue: postgresQueue(pool, { schema }) };
const crash = env.KW_CRASH;
const die = () => process.kill(process.pid, 'SIGKILL');

if (crash === 'after-save') {
  const save = pair.storage.saveRun.bind(pair.storage);
  // Dies the moment the save recording step a commits: before anything else this process would do.
  pair.storage.saveRun = async (stored, events, jobs) => {
    const saved = await save(stored, events, jobs);
    if (saved && stored.run.steps.a?.status === 'succeeded') die();
    return saved;
  };
}

const runtime = createRuntime({
  ...pair,
  handlers: {
    'email.send': (ctx: StepContext) => {
      appendFileSync(env.KW_CALLS!, `${ctx.node.id}\n`);
      if (crash === 'in-step' && ctx.node.id === 'a') die();
      return { output: { sent: ctx.node.id } };
    },
  },
});

void (async () => {
  for (let i = 0; i < 200; i++) {
    if (!(await runtime.drain())) await new Promise((r) => setTimeout(r, 25));
  }
  process.exit(2);
})();
