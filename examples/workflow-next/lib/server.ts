/**
 * One backend per server process, with one worker loop.
 *
 * It lives on `globalThis` because Next.js may load this module more than
 * once (per route bundle, and again on every hot reload in development); a
 * second copy would mean a second, empty memory store. With the Postgres
 * adapters the store is shared anyway, and workers usually run in their own
 * process: `runtime.work({ concurrency: 10 })` in a small Node script.
 */
import { createExample, type Example } from './backend';
import { createRoutes, type Routes } from './routes';

interface Server {
  app: Example;
  routes: Routes;
  workers: { stop(): Promise<void> };
}

const holder = globalThis as typeof globalThis & { __kwWorkflowExample?: Server };

export function server(): Server {
  if (!holder.__kwWorkflowExample) {
    const app = createExample();
    // Started once, on first use: picks up webhook runs, retries, delays and resumed approvals.
    const workers = app.runtime.work({ concurrency: 5, pollMs: 200 });
    holder.__kwWorkflowExample = { app, routes: createRoutes(app), workers };
  }
  return holder.__kwWorkflowExample;
}
