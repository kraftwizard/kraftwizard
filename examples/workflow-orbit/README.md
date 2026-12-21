# Orbit CRM: a host app and a worker on Postgres

Orbit is the made-up CRM the product site embeds the editor in. This is its
backend: a web process that starts runs and a worker process that runs
their steps, sharing one Postgres database and nothing else. No Redis, no
other services.

```bash
npm run dev
```

Run it from this folder after `npm install` in `sdk/`. With `DATABASE_URL`
set it uses that database; without it, it starts a throwaway one from your
local PostgreSQL 16 install (deleted on exit), or tells you how to start one
with Docker. It builds both processes, then starts the web process on
http://localhost:4192 and one worker.

## Try

1. **Move** Northwind Labs to Won. Orbit emits `deal.stageChanged`, the web
   process queues a run, and the worker books a kick-off ticket and posts in
   #orbit-wins. Refresh to see them.
2. In another terminal, `npm run webhook` sends a signed delivery from the
   website's support form; it answers `202` with the run ID, and the worker
   opens a ticket. Sent again with the same ID, it starts nothing.
3. **Sign in as** Sam, a viewer: the page shows no runs and no Move buttons,
   and the routes refuse both. Peter's account, Initech, has used up its
   plan: moving a deal starts nothing, and its webhook answers `429`.
4. The stalled-deals digest runs every weekday at 09:00 London time. Each
   worker checks the schedule; each tick starts one run.

Every run carries `hostRef`, the ID of the usage row Orbit's `beforeStart`
reserved for it — schedule ticks included — on the run and every one of its
events. That's how a meter ties a run to a bill.

## Files

| File | What it shows |
|---|---|
| `server/orbit.ts` | The runtime on `postgresAdapters`, `beforeStart` with the run's `source` and a `hostRef`, plan limits with `QuotaError`, Orbit's event |
| `server/http.ts` | The page and routes on `node:http`, a role check on each, and the webhook through `expressWebhook` |
| `server/host.ts`, `server/worker.ts` | The two processes: one starts runs, one calls `runtime.work()` |
| `server/steps.ts`, `server/handlers.ts` | Orbit's own steps and event; idempotent writes with `ctx.idempotencyKey` |
| `server/workflows.ts` | The three automations: an app event, a schedule, a signed webhook |
| `server/db.ts` | Orbit's own tables beside the runtime's schema |
| `scripts/dev.mjs`, `scripts/build.mjs` | The throwaway database, and the build that resolves the packages to their sources |

There's no Express or Fastify here: `expressWebhook` takes requests by their
shape, so `http.ts` hands it a `node:http` request with the raw body, as
`express.raw()` would. With Express itself, it's the one line in that file's
header comment; `fastifyWebhook` works the same way for Fastify.

The editor isn't in this example: the Next.js and Vite examples embed it.
Environment: `DATABASE_URL`, `PORT` (4192) and `ORBIT_WEBHOOK_SECRET` (a
development one is built in). [Postgres in production](../../packages/workflow-core/docs/postgres.md)
covers pools, workers and retention.
