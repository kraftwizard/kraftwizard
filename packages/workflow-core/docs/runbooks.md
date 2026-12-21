# Runbooks

What to do when the workflow runtime misbehaves in production, on the
Postgres adapters. Each starts from what you see, the signal (from
`runtime.health()`, the [gauges](postgres.md#monitoring) or the logs), and
ends with how to check it is fixed. The SQL assumes the default schema,
`kraftwizard`.

## The queue is stuck: due jobs wait, and nothing runs

**You see:** `health().ok` is false, and `queue.oldestDueMs` keeps growing;
`kw.queue.due` stays up.

1. **Are workers alive?** Check `runtime.liveness()` on each worker process,
   or your process supervisor. No workers, or none with `ok`, means restart
   them. A worker loop stuck on a hung call shows `stalledMs` growing.
2. **Can they reach the database?** `runtime.readiness()` reports the storage
   and queue checks with their errors. Fix the connection: credentials,
   pool size, `max_connections`.
3. **Are they serving the right tenants?** With dedicated pools, a
   tenant pinned to a pool whose workers aren't running waits forever. Look
   at `kw.queue.tenant_lag_ms`: one tenant lagging alone points at its pool,
   or at its `tenantConcurrency`.
4. **Is one workflow capped?** A job waits while its workflow has
   `workflowConcurrency` jobs leased. Check the leased jobs of that workflow:

   ```sql
   SELECT workflow_key, count(*) FROM kraftwizard.jobs WHERE lease_until > (extract(epoch from now()) * 1000) GROUP BY 1 ORDER BY 2 DESC LIMIT 10;
   ```
5. **Is the database slow?** `pg_stat_activity` for long-running statements
   and lock waits on `kraftwizard.jobs`, `queue_tenants` or `queue_meta`.
   A dequeue normally takes a few milliseconds ([measured](postgres.md#measured-throughput)).

**Fixed when:** `kw.queue.oldest_due_ms` falls and `health().ok` is true.

## Leases expire: steps run again, or `run.poison` failures

**You see:** `health().queue.expiredLeases` above 0, steps with more
attempts than they failed, `kw.jobs.poison` rising, or warnings that a lease
was lost.

- **A worker died or was killed mid-step.** Its leases expire after
  `leaseMs` and another worker runs those steps again, with the same
  idempotency key. Nothing to do, unless it keeps happening: then find out
  why the worker dies (out of memory? a deploy that doesn't wait for
  `stop({ deadlineMs })`?).
- **Workers stall past `leaseMs`.** The heartbeat extends leases every
  `leaseMs / 3`. A blocked event loop (a CPU-heavy custom step, a huge JSON
  parse) stops it, the lease is lost, and the step is aborted. Raise
  `leaseMs`, move the heavy work off the event loop, or use fewer
  `concurrency` slots per process.
- **Clocks disagree.** Without a `clock` option, leases use the database's
  clock, so worker clocks don't matter for leases. With an injected clock in
  production, they do: remove it.
- **A job keeps failing outside its step** until `maxDeliveries` fails its run
  with `run.poison`. The log line "A job failed; it will be retried" names the
  run and the error. A database refusing a save (a value it can't store, a
  constraint) is the usual cause. Fix it, then `runtime.retry()` the run.

**Fixed when:** `expiredLeases` stays at 0, and no new `run.poison`.

## A run is stuck: it says running or waiting, and nothing happens

1. Look at it: `runtime.get(tenantId, runId)` and `runtime.events(…)`. A
   `waiting` run past its `waiting.resumeAt` or `deadline`, or a `running`
   run with no recent events, may have lost its job.
2. Check it has one: `queue.jobsFor(tenantId, runId)`, or

   ```sql
   SELECT kind, wait_id, run_at, lease_until FROM kraftwizard.jobs WHERE tenant_id = $1 AND run_id = $2
   UNION ALL SELECT kind, wait_id, run_at, NULL FROM kraftwizard.timers WHERE tenant_id = $1 AND run_id = $2;
   ```
3. No job: run `runtime.sweep()`. `work()` does it every minute, but a host
   that drives `drain()` itself must call it (`health()` warns `sweep.stale`).
   A sweep gives a job back to quiet runs that have none, and logs "A run had
   lost its job". With `postgresAdapters`, which share an outbox, this should
   never be needed; if it is, report it.
4. A job, but it never runs: see [the queue is stuck](#the-queue-is-stuck-due-jobs-wait-and-nothing-runs).

## Restoring from a backup

**Backups.** The runtime keeps everything in its schema: runs, events, blobs,
definitions, activations, schedules and the queue. Back up the whole database
with your platform's continuous archiving (point-in-time recovery). On a
managed Postgres that is on by default; on your own, `archive_mode = on` with
WAL archiving and periodic base backups (`pg_basebackup`). A nightly
`pg_dump -n kraftwizard` alone loses up to a day of runs.

**After a point-in-time restore**, the database is consistent as of the
restore point, and the queue matches the runs: with the outbox, a job is
committed with the save that needs it. What the restore can't undo is what
steps did outside — emails sent, records created — after the restore point.
Those steps run again when their runs continue, with the same idempotency
keys, so services that honour idempotency keys don't act twice.

1. Stop every worker (`stop({ deadlineMs })`), so nothing writes during the
   restore.
2. Restore to the chosen point.
3. Start one worker and let it sweep (`runtime.sweep()`), then the rest.
4. Check: `health().ok`, and `kw.runs.open` close to what it was at the
   restore point.

**Restoring one tenant** from a backup is a data operation of its own:
`exportTenant` from a copy of the backup, then import it with your own tools.
There is no import today.

## Upgrading the schema

`migrate()` on start only reads the version when the schema is current. An
upgrade waits at most `lockTimeoutMs` for its locks and fails rather than
block readers; retry it at a quiet time. New indexes on large tables are
built `CONCURRENTLY`. An interrupted build leaves an invalid index, which the
next `migrate()` drops and builds again. There is no automatic downgrade:
restore from backup to go back a version.

## Pausing a workflow or a tenant during an incident

**You see:** a workflow, or every workflow of one tenant, is doing harm — a
partner API rejecting calls, a bad version sending wrong mail — and you want
it to stop without losing its runs.

1. **Flip your switch.** The runtime asks the `paused(tenantId, workflowId)`
   option before every step and every schedule tick; keep the switch in your
   own store, cached, since it is asked often:

   ```ts
   import pg from 'pg';
   import { createRuntime } from '@kraftwizard/workflow-core';
   import { postgresAdapters } from '@kraftwizard/workflow-core/postgres';

   // A tenant ID, or `tenantId/workflowId`, for each switch that's on; refresh it from your store.
   const incidents = new Set<string>();
   const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
   const runtime = createRuntime({ ...postgresAdapters(pool), paused: (tenantId, workflowId) => incidents.has(tenantId) || incidents.has(`${tenantId}/${workflowId}`) });
   ```
2. **Runs hold before their next step.** A queued or running run becomes
   `paused` with `run.paused` (`by: "switch"`) at its next job; a step already
   running finishes and is saved. A waiting run stays `waiting` until its
   delay, event, approval or deadline ends, then holds too, the wait's
   outcome recorded. New runs still queue, and hold. Dry test runs call
   nothing, so they go on.
3. **Schedules wait.** Ticks due while paused don't start; when the switch is
   off, the next `runSchedules()` handles them by the schedule's
   missed-schedule policy (`once`, `all` or `skip`).
4. **Resume.** Turn the switch off, then `await runtime.resumeHeld(tenantId,
   { workflowId })` (or without `workflowId`, the whole tenant): every run the
   switch held continues from its saved state, and it returns how many.
   Runs someone paused by hand with `pause()` stay paused.

**Check:** `runtime.list(tenantId, { status: 'paused' })` empties of held
runs, and `kw.runs.open{status=paused}` falls.

