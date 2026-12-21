# Postgres in production

`@kraftwizard/workflow-core/postgres` holds the reference storage and queue
adapters: runs, events and the job queue in one Postgres database. They pass
the same [conformance suite](adapters.md#running-the-conformance-suites) as the
in-memory adapters. This guide covers setting them up, the tables, tuning,
workers, retention, monitoring, and what the load test measured.

## Setup

The adapters take a `pg.Pool` (or anything with the same `query(text, values)`
and `connect()`); `pg` is an optional peer dependency.

```bash
npm install @kraftwizard/workflow-core pg
```

```ts
import pg from 'pg';
import { createRuntime } from '@kraftwizard/workflow-core';
import { builtInHandlers } from '@kraftwizard/workflow-core/steps';
import { migrate as migrateDatabase, postgresAdapters } from '@kraftwizard/workflow-core/postgres';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
await migrateDatabase(pool, { schema: 'kraftwizard' });

const runtime = createRuntime({
  ...postgresAdapters(pool, { schema: 'kraftwizard' }),
  credentials,
  handlers: builtInHandlers({ mail }),
  tenantConcurrency: 5,
});
```

- **`postgresAdapters(pool, options)`** returns `{ storage, queue }`, linked
  as a **transactional outbox**: every save writes the jobs it queues,
  and acks the job it records, in the same transaction. A crash between a
  save and an enqueue can't strand a run, and a failed ack can't run a step
  twice. `postgresStorage(pool, { queue })` links them the same way;
  `postgresStorage` and `postgresQueue` built apart still work, with the
  weaker guarantee in [adapters](adapters.md#the-outbox-and-the-sweeper).
- **`migrate(pool, { schema?, lockTimeoutMs? })`** creates the schema, tables
  and indexes, or upgrades an older schema. Every process can run it on start
: on a current schema it only reads `<schema>.migrations` and takes no
  lock on the tables. An upgrade takes an advisory lock so starts take turns,
  waits at most `lockTimeoutMs` (default 10 s) for a table lock and fails
  rather than queue every reader behind it, and builds new indexes on tables
  in use `CONCURRENTLY`, outside the transaction. It's exported as `migrate`,
  like the format's `migrate()`; import it under another name.
- **`schema`** defaults to `kraftwizard`. Give the same one to `migrate`,
  `postgresStorage` and `postgresQueue`. It must be a plain identifier.
  Separate schemas give separate, independent installs in one database (the
  tests and the load test use one per run).
- `SCHEMA_SQL(schema)` returns the current version's SQL for an empty
  schema, if your migration tool should own it. The schema records its
  version in `<schema>.migrations` (today: 6). Version 2 added
  `inbound_counts`; version 3 added `runs.wait_events` (every event
  a run's parallel branches wait for), `flow_counters` (throttles and
  debounce) and `jobs.priority`; version 4 added
  `runs.saved_ms` and `runs.wake_ms` with their indexes, and an index on
  `jobs (tenant_id, run_id)`, for the sweeper; version 5 adds the
  `timers` table, moving delayed jobs into it, and the `runs_open`
  index.
- **Clocks.** Without a `clock` option, queue leases are taken, extended and
  compared on the database's clock, so workers on hosts whose clocks
  disagree still agree on who holds a job. Other times — when a delay ends,
  when a run was saved — come from the runtime's clock; keep hosts on NTP.
  With a `clock` (tests), every time comes from it.

The role needs `CREATE` on the database for `migrate`, and `SELECT`, `INSERT`,
`UPDATE`, `DELETE` on the schema's tables afterwards.

## Row-level security (optional)

For defence in depth beyond the adapters' own `tenant_id` filters,
turn on row-level security. Every query then runs in a transaction that tells
the database whose rows it may touch, and policies on the tenant tables
refuse every other tenant's rows. A tenant-scoped query that ever forgot its
filter would find nothing, rather than another tenant's data.

```ts
import pg from 'pg';
import { createRuntime } from '@kraftwizard/workflow-core';
import { migrate as migrateDatabase, postgresAdapters } from '@kraftwizard/workflow-core/postgres';

// Migrate as the tables' owner; run the app as a role that isn't a superuser — superusers bypass row-level security.
await migrateDatabase(new pg.Pool({ connectionString: process.env.DATABASE_OWNER_URL }), { schema: 'kraftwizard', rowLevelSecurity: true });
const app = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const secured = createRuntime({ ...postgresAdapters(app, { schema: 'kraftwizard', rowLevelSecurity: true }) });
```

- **What's guarded:** `definitions`, `runs`, `run_events`, `wait_tokens`,
  `blobs`, `activations`, `schedules`, `jobs`, `timers` and `queue_tenants`,
  each by its `tenant_id`. The policies are forced, so the tables' owner is
  held to them too. Counters, claims and inbound limits have no tenant
  column; their keys start with the tenant ID.
- **How a query says whose rows it may touch:**
  - `kraftwizard.tenant_id`, set for each transaction with
    `set_config(…, true)`;
  - or `kraftwizard.scope = 'all'`, for the scans that serve every tenant by
    design: the scheduler, the sweeper, dequeuing, pruning, gauges, and a
    link's token lookup.
- **Who may scan across tenants:** only a member of the system role. Saying
  `scope = 'all'` isn't enough: the policies also ask the schema's
  `kw_is_system()`, which checks the connection's role.
  - Name the role with `migrate(…, { rowLevelSecurity: true, systemRole })`.
    It must exist. Later migrations without `systemRole` keep it. A first
    migration without it takes the role running the migration.
  - Connect the runtime as a member, and keep your app's own roles out of it.
    Then a query of your app's that says `scope = 'all'` still finds only its
    tenant's rows.
  - A scan by a role outside it fails with an error that says so, rather than
    finding nothing.
  - Claims and flow counters have no tenant column, so any role may use them.
- **Cost:** each query becomes its own short transaction, which is four round
  trips instead of one. The conformance suites run both ways in the tests.
- **Grants:** the app role needs `USAGE` on the schema, `SELECT`, `INSERT`,
  `UPDATE` and `DELETE` on its tables, and `USAGE` on its sequences.
- **Through PgBouncer:** works in transaction pooling, since the settings are
  local to each transaction.
- **Migrations:** `migrate(…, { rowLevelSecurity: true })` adds the policies
  and `kw_is_system()` once. After that, a start only checks they're there and
  takes no lock. Run it before starting a new version: a scan across tenants
  needs `kw_is_system()`.

## A host's write with each run

`postgresStorage(pool, { onCreateRun })` and `postgresAdapters` run your
`onCreateRun(created, tx)` in the transaction that creates each run, once per
run created. `tx` is that transaction's connection, so a count or a
reservation you write there commits with the run or not at all. Throw to
refuse the run. See "Counting a run in the step that creates it" in the
operations guide.

## Tables and indexes

Runs are stored as JSON with the columns the filters need copied out. The
queue is kept apart from run history and the event log, so the hot table stays
small. Hot tables are keyed by sequences or time-ordered IDs, never random
UUIDs.

| Table | Holds | Keys and indexes, and why |
|---|---|---|
| `migrations` | The schema versions applied | `version` |
| `definitions` | Every definition a run or activation used, by content hash; a run always runs the exact definition it started on | `(tenant_id, hash)`. `trigger_event` is copied out so app events find their listeners. |
| `runs` | One row per run: the run record and the runtime's state as `jsonb`, and `rev` for optimistic concurrency (a save only succeeds if `rev` is unchanged, which is how a resume happens once) | `(tenant_id, id)`; `seq` orders runs and pages them without `OFFSET`. `runs_tenant_seq`, `runs_workflow_seq`, `runs_status_seq`, `runs_mode_seq`: run history newest first, by workflow, status and mode. `runs_queued_at`: date ranges, usage and retention. `runs_idempotency` (partial): finds an earlier run for a repeated idempotency key. `runs_event_waits_all` (GIN, partial): runs with a branch waiting for an app event, on `wait_events`. |
| `run_events` | The event log, append-only | `seq`; `run_events_run` lists a run's events in order. Deleted with the run (`ON DELETE CASCADE`). |
| `wait_tokens` | Hashes of the current approval's resume tokens | `token_hash`, so an approve link finds its run without a tenant. `wait_tokens_run` replaces a run's tokens on save. Cascades with the run. |
| `blobs` | Step outputs over 256 KB, stored by reference | `(tenant_id, ref)`; `blobs_run` deletes them with their run. No foreign key: a blob is written before its run is saved. |
| `activations` | The active version of each workflow | `(tenant_id, workflow_id)` |
| `schedules` | Each active schedule's next tick | `(tenant_id, workflow_id)`; `schedules_next_at` finds due ticks across tenants. |
| `timers` | Delayed jobs: a delay, a deadline, a retry backoff, a throttle's next window | `run_at`; each moves to `jobs`, taking its fair rank, when it comes due, so a dequeue reads only due jobs however many are delayed. With a million delayed jobs a dequeue stays under a millisecond (a test holds it under 15 ms; it was 79 ms before). |
| `claims` | Keys claimed once for a time (`claimOnce`) | `claim_key`. Webhook deliveries and batch items are claimed here; the keys carry the tenant ID. |
| `jobs` | The queue: IDs only, no payload; times in clock milliseconds | `id`. `jobs_order_priority (rank − priority × 64, seq)`: workers lease in fair order, a high-priority job up to 64 places ahead and a low one 64 behind. `jobs_leased_tenant` and `jobs_leased_workflow` (partial, leased jobs only): count live leases for the per-tenant and per-workflow caps. |
| `queue_tenants` | Each tenant's next fair rank | `tenant_id` |
| `queue_meta` | One row: the highest rank leased so far | `id = 1` |
| `inbound_counts` | Requests from outside per tenant, kind and minute | `(key, win)` |
| `flow_counters` | Throttle and debounce counters, each starting again once left alone for its time to live | `key`, which starts with the tenant ID, so deleting a tenant removes its counters. |

How fair queuing works: each enqueued job gets the next rank of its
tenant, and a tenant that has nothing queued starts just after the highest
rank already leased. Workers lease in `(rank, seq)` order with
`FOR UPDATE SKIP LOCKED`. So tenants' jobs interleave: a tenant that arrives
behind another's backlog of 100,000 has its first job leased after about one
job of each tenant with work queued, not after the backlog.

## Vacuum and autovacuum

The `jobs` table is small but churns: every step inserts a job, updates it
when it's leased and deletes it when it's done. `queue_meta` is one row
updated by every lease. `runs` is updated after every step. With stock
autovacuum, which waits for 20 % of a table to be dead, a busy queue collects
dead rows between vacuums and dequeues slow down.

Starting points — the load test ran on stock settings and didn't measure these:

```sql
ALTER TABLE kraftwizard.jobs SET (
  autovacuum_vacuum_scale_factor = 0,
  autovacuum_vacuum_threshold = 5000,
  autovacuum_analyze_scale_factor = 0,
  autovacuum_analyze_threshold = 5000,
  autovacuum_vacuum_cost_delay = 0
);
ALTER TABLE kraftwizard.queue_meta SET (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 1000, autovacuum_vacuum_cost_delay = 0);
ALTER TABLE kraftwizard.queue_tenants SET (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 1000);
ALTER TABLE kraftwizard.runs SET (autovacuum_vacuum_scale_factor = 0.02, fillfactor = 80);
```

- A fixed threshold instead of a percentage vacuums the queue after so many
  changes, however small it is. No cost delay lets the vacuum finish quickly;
  the table is small.
- `fillfactor = 80` on `runs` leaves room in each page, so more step saves can
  be heap-only updates. It applies to pages written after the change.
- Vacuum can't remove rows a still-open transaction might see. A long-running
  query or an idle-in-transaction session on the primary — a report, a stuck
  migration — stops the queue's cleanup. Set
  `idle_in_transaction_session_timeout`, run reports on a replica, and watch
  `n_dead_tup` for `jobs` in `pg_stat_user_tables`.

## Connection pools

A worker holds a connection only for the length of a query, except while it
leases jobs (one short transaction) and when it starts a run with an
idempotency key (one short transaction). Each job in flight runs its queries
one after another. So a pool of the worker's `concurrency` plus a few is
enough:

- **Per worker process:** `max` ≈ `concurrency` + 5 (leasing, lease
  heartbeats, schedules). The load test used a pool of 40 for concurrency 8
  and 32 in one process.
- **Processes that only start runs** (your web servers): a small pool; a start
  is a few short queries.
- **In total**, all processes' pools must fit under Postgres's
  `max_connections` (100 by default) with room for administration. With many
  processes, put PgBouncer in front. The adapters use only transaction-scoped
  advisory locks and unnamed statements, so transaction pooling suits them;
  that set-up hasn't been load-tested.

A step that waits for a slow API holds a worker slot, not a connection.

## Workers

```ts
import { createRuntime } from '@kraftwizard/workflow-core';
import { postgresAdapters } from '@kraftwizard/workflow-core/postgres';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 25 });
const runtime = createRuntime({ ...postgresAdapters(pool), credentials, tenantConcurrency: (tenantId) => (tenantId === 'big-customer' ? 10 : 4) });

const workers = runtime.work({ concurrency: 20, leaseMs: 60_000, pollMs: 500, scheduleEveryMs: 10_000 });

process.on('SIGTERM', async () => {
  // Takes no new jobs, waits up to 20 s for the ones in flight, then gives the rest back.
  await workers.stop({ deadlineMs: 20_000 });
  await pool.end();
  process.exit(0);
});
```

| Option | Default | What it does |
|---|---|---|
| `concurrency` | 10 | Jobs this process runs at once. A job is one step of one run. |
| `leaseMs` | 60,000 | How long a leased job is this worker's. The worker extends its leases every `leaseMs / 3` while their steps run. |
| `pollMs` | 500 | How long to wait before asking again when the queue was empty. A finished job wakes the loop at once. |
| `scheduleEveryMs` | 10,000 | How often this process checks for due schedule ticks. Every worker checks; each tick fires once. |
| `sweepEveryMs` | 60,000 | How often this process runs `runtime.sweep()`, which gives a job back to any run that lost one. 0 turns it off. |

And on `createRuntime`:

- **`tenantConcurrency`**: most jobs one tenant has leased at once,
  across all workers — a number, or a function of the tenant ID, so a plan can
  raise it.
- **`limits`**: the [limits](#limits), for every tenant or per tenant.
- **`maxDeliveries`** (default 20): a job delivered this many times
  without finishing — it keeps failing outside its step, say a save the
  database refuses — fails its run with `run.poison` instead of repeating
  its step for ever. With the backoff, 20 deliveries is about 15 minutes.

What happens when things go wrong:

- **A process dies**: its leases expire after `leaseMs` and another worker
  takes the jobs. The step that was running runs again, with the same
  idempotency key; the run's saved state never loses a finished step, and —
  with the outbox — a step whose result was saved never runs again. A test
  kills a worker inside a step and right after a save, on a real database.
- **A lease is lost** (the process stalled past `leaseMs`, or the database
  was unreachable when it extended): the step is aborted through
  `ctx.signal` and its result is dropped; the worker that leased the job
  next runs it. A failure to extend or give back a lease is logged,
  never thrown.
- **Stopping**: `stop({ deadlineMs })` waits up to `deadlineMs` (default
  30 s) for the steps in flight, then aborts them and gives their jobs back,
  so another worker takes them at once rather than when the leases run out.
  Set it below your platform's grace period (Kubernetes waits 30 s).
- **A job fails outside a step** (the database was unreachable): it goes back
  on the queue with backoff, up to a minute, and is retried — until
  `maxDeliveries`, when its run fails with `run.poison`.

The per-workflow cap is `workflowConcurrency` on `createRuntime`: a
number, or a function of the tenant and workflow ID returning a number or
`undefined` for no cap of its own. The runtime puts it on each job as
`workflowCap`, and the queue leases at most that many jobs of one workflow at
once, inside the tenant's own cap.

### Dedicated workers

A tenant can have workers of its own, on an enterprise plan for example. Name pools
of tenants in `pools`, start each pool's workers with `work({ pool })`, and
start the shared workers without one: they never lease a pinned tenant's
jobs, and a pool's workers lease only its tenants'. Fair queuing still
applies inside each pool.

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';

const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue(), pools: { acme: ['t_acme'], globex: ['t_globex'] } });

// On Acme's own machines:
const acme = runtime.work({ pool: 'acme', concurrency: 16 });
// Everywhere else — never serves Acme or Globex:
const shared = runtime.work({ concurrency: 32 });
await Promise.all([acme.stop(), shared.stop()]);
```

The queue must honour tenant filters (`QueueAdapter.tenantFilter`); both
reference queues do, and a runtime with pools refuses to start workers on one
that doesn't.

## Retention

Runs, their events and stored outputs stay until you delete them.
`runtime.pruneRuns` deletes finished runs older than an age, for every tenant
or one, in batches, auditing each tenant's deletion. Run it on your own
schedule, say nightly:

```ts
import { createRuntime } from '@kraftwizard/workflow-core';
import { postgresAdapters } from '@kraftwizard/workflow-core/postgres';
import pg from 'pg';

const runtime = createRuntime({ ...postgresAdapters(new pg.Pool()) });
// Finished runs queued more than 30 days ago, every tenant, 500 at a time.
const deleted = await runtime.pruneRuns({ olderThan: 30 * 86_400_000 });
// One tenant on a longer plan keeps 90 days: prune it on its own instead.
await runtime.pruneRuns({ olderThan: 90 * 86_400_000, tenantId: 'acme' });
console.log(deleted);
```

Retention per tenant, by plan for example: give `olderThan`
as a function of the tenant ID, in ms — null keeps everything — and the
tenants in `tenantId`. Each is pruned by its own retention; waiting and
paused runs are never touched, and stored outputs go with their runs.

```ts
declare const runtime: import('@kraftwizard/workflow-core').Runtime;
const DAY = 86_400_000;
const tiers: Record<string, 'free' | 'pro'> = { acme: 'pro', globex: 'free' };
await runtime.pruneRuns({ tenantId: Object.keys(tiers), olderThan: (tenantId) => (tiers[tenantId] === 'pro' ? 90 : 7) * DAY });
```

`work()` also prunes every hour (`pruneEveryMs`): throttle, debounce and claim
counters past their time to live, and blobs of finished runs that the run no
longer refers to — a replaced output, or one written by a save that lost.
`runtime.prune()` does it once.

For finer filters, delete per tenant with `deleteRuns`:

```ts
declare const runtime: import('@kraftwizard/workflow-core').Runtime;
const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString();
for (const tenantId of ['acme', 'globex']) {
  // Finished runs queued before the cutoff, with their events, tokens and stored outputs.
  const deleted = await runtime.deleteRuns(tenantId, { to: cutoff }, { type: 'system', id: 'retention' });
  console.log(tenantId, deleted);
}
```

Without a `status` in the filter, only finished runs are deleted (succeeded,
failed, filtered, cancelled, timed out). Name a status — `{ status: 'waiting',
to: cutoff }` — to delete unfinished ones too. Filters also take
`workflowId`, `mode` (`test` runs can go sooner), `version` and `from`. Each
call sends a `runs.deleted` audit event to your `audit` sink.

Deleting rows doesn't shrink the files; autovacuum makes the space reusable.
For large one-off deletions, run them in batches by date.

## Tenant export and deletion

**Erasing a person or a submission (GDPR).** Start runs with the keys of the
data subjects they hold — `start(def, input, { tenantId, subjects: ['person:42',
'submission:9'] })`, at most 20 — and the runs they start (replays, Run workflow
steps, error paths) carry them too. Then:

```ts
declare const runtime: import('@kraftwizard/workflow-core').Runtime;
await runtime.eraseSubject('acme', 'person:42', { type: 'user', id: 'dpo@acme.com' }); // every run, any status, with events, tokens and outputs
await runtime.deleteRuns('acme', { ids: ['run_123'], status: ['succeeded', 'failed'] }); // particular runs
const left = await runtime.list('acme', { subject: 'person:42' }); // none
console.log(left.items.length);
```

Both are audited as `runs.deleted`. A step running for an erased run when it
goes fails to save and stops. Schema version 6 adds `runs.subjects` and its
index.

**Metering.** `runtime.usage(tenantId, { from, to })` counts each production
run once, however many steps, retries or loop passes it took; test runs are
counted apart, and replays and re-runs (`replays`) are never metered.

For a data-export request or a customer who leaves:

```ts
const data = await runtime.exportTenant('acme'); // { schema: 'kw.tenant-export/1', definitions, activations, schedules, runs: [{ run, state, events, blobs }] }
await runtime.deleteTenant('acme'); // runs, events, tokens, outputs, definitions, activations, schedules and queued jobs
console.log(data.runs.length);
```

`exportTenant` is JSON and holds everything stored for the tenant.
`deleteTenant` removes the tenant's queued jobs first, then its rows in one
transaction; a step running for that tenant at that moment fails to save and
stops. Both send an audit event. Secrets and connections live in your
credentials store, not here.

## Monitoring

**Health.** Three questions, three calls:

- **`runtime.liveness()`** — is this process alive? `ok` while every worker
  loop `work()` started has gone round in the last minute. A loop stuck on a
  hung call, or a blocked event loop, makes it false: restart the process.
  It reads nothing from the database, so a database outage doesn't restart
  every worker.
- **`runtime.readiness({ timeoutMs })`** — can it work now? The storage and the
  queue each answer within `timeoutMs` (default 2 s). Take the process out of
  rotation while it is false; don't restart it.
- **`runtime.health()`** — is the queue healthy? `ok: false` when a lease has
  expired unrenewed (a worker died or is stuck) or the oldest due job has
  waited a minute or more. It describes the whole queue, not this process:
  use it for alerts and dashboards. Its `warnings` say when runs that lose
  their job would stay stuck: `sweep.stale` when no `sweep()` has run for 15
  minutes, `sweep.unsupported` for adapters that can neither share an outbox
  nor be swept.

```ts
import { createRuntime } from '@kraftwizard/workflow-core';
import { postgresAdapters } from '@kraftwizard/workflow-core/postgres';
import pg from 'pg';

const runtime = createRuntime({ ...postgresAdapters(new pg.Pool()) });
const live = runtime.liveness(); // { ok, workers, stalledMs }
const ready = await runtime.readiness(); // { ok, checks: { storage, queue } }
const { ok, queue, warnings } = await runtime.health();
// queue: { due, delayed, leased, oldestDueMs, expiredLeases }
console.log(live.ok, ready.ok, ok, queue.due, warnings);
```

**Driving the runtime yourself.** `work()` sweeps every minute. A host that
calls `drain()` from its own loop, a cron or a serverless function instead
must call `runtime.sweep()` somewhere too — every few minutes is plenty — or
a run whose job was lost is never found (`health()` warns with
`sweep.stale`). With `postgresAdapters` a save and its jobs commit together,
so sweeping is a safety net; with adapters built apart, or the in-memory
ones built separately, it is what recovers a run after a crash.

`queue.stats()` (what `health()` reads) counts the `jobs` table, which holds
only due and leased work, and the `timers` table of delayed jobs. Poll it
every few seconds, not on every request.

**Metrics and traces.** Pass `metrics` and `tracer` to `createRuntime`. The
tracer interface is OpenTelemetry's `startSpan` shape; attributes carry IDs,
never payloads.

| Name | Kind | Attributes |
|---|---|---|
| `kw.runs.started` | counter | `mode` |
| `kw.runs.finished` | counter | `status`, `mode` |
| `kw.step.duration` | histogram, ms | `type` |
| `kw.step.retries` | counter | `type` |
| `kw.events` | counter | `type` (every run event) |
| `kw.jobs.poison` | counter | `kind` |
| `kw.runs.recovered` | counter | runs `sweep()` gave a job again |
| `kw.queue.due`, `.delayed`, `.leased`, `.expired`, `.oldest_due_ms` | gauge | |
| `kw.runs.open` | gauge | `status`: queued, running, waiting, paused |
| `kw.queue.tenant_lag_ms` | gauge | `tenant`: the 20 tenants whose oldest due job has waited longest |
| `kw.queue.tenant_due` | gauge | `tenant`: due jobs, for the same 20 tenants |
| span `kw.job` | trace | `kw.tenant`, `kw.run`, `kw.job.kind`, `kw.job.deliveries` |
| span `kw.step` | trace | `kw.tenant`, `kw.run`, `kw.step`, `kw.step.type`, `kw.attempt`; a child of its job's span |
| span `kw.run` | trace | `kw.tenant`, `kw.run`, `kw.workflow`, `kw.workflow.version`, `kw.run.mode`, `kw.run.status`; from the run's start to its end, recorded as it ends |

Gauges need `metrics.gauge`; `work()` reports them every `metricsEveryMs`
(default 15 s), and `runtime.observe()` does it once. For OpenTelemetry,
`otelTracer(api)` from `@kraftwizard/workflow-core/ops` adapts the
`@opentelemetry/api` module you already use, and `jsonLogger()` writes one
JSON object per line, a step's lines carrying `tenantId`, `runId`,
`workflowId` and `stepId` ([operations](operations.md#observability-g-25)).

```ts
import { createRuntime, MemoryQueue, MemoryStorage, type Metrics } from '@kraftwizard/workflow-core';

const counts = new Map<string, number>();
const metrics: Metrics = {
  counter: (name, value, attributes) => {
    const key = `${name}${JSON.stringify(attributes ?? {})}`;
    counts.set(key, (counts.get(key) ?? 0) + value);
  },
  histogram: (name, value, attributes) => console.log(name, value, attributes),
};

const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue(), metrics, logger: console });
```

**Events.** `runtime.on('run.failed', fn)` (or `'*'`) receives run events as
they're saved — in the process that saved them. To alert on every failure
across workers, subscribe in every worker, or read `runtime.list(tenantId, {
status: 'failed', from })`.

Worth alerting on: `health().ok` false for more than a minute,
`oldestDueMs` growing, the rate of `kw.runs.finished{status=failed}`, and dead
rows in `jobs`.

## Limits

The runtime's limits, with the error code a breach records:

| Limit | Default | Code |
|---|---|---|
| `payloadBytes` — trigger payload | 1 MB | `limit.payload` (webhooks answer 413) |
| `inlineOutputBytes` — output kept in the run's state | 256 KB | larger outputs are stored as blobs |
| `outputBytes` — largest output, above `httpResponseBytes` so a response at its cap fits with its status and headers | 12 MB | `limit.output` |
| `stateBytes` — the run's saved record and state, outputs stored as blobs not counted | 16 MB | `limit.state`: the step, or the For each, that would go over fails, and its output isn't kept |
| `definitionBytes` — a definition that can be started or activated | 2 MB | `limit.definition` |
| `renderMs` — the time one step's templates may take, all together | 1 s | `step.template` |
| `stepsPerRun` — steps executed, loop passes included unless `countLoopIterations` is off | 500 | `limit.steps` |
| `countLoopIterations` — whether every pass of a loop counts toward `stepsPerRun`; off, only the first does | on | — |
| `loopStepsPerRun` — steps in a loop's later passes when `countLoopIterations` is off | 50,000 | `limit.loopSteps` |
| `loopItems` — items in one For each, and passes in one Repeat | 1,000 | `limit.loopItems`, `limit.loopPasses` |
| `subworkflowDepth` — how deep Run workflow steps may call workflows | 5 | `limit.depth` |
| `activeSeconds` — run time, waits excluded | 15 minutes | `limit.activeTime` (run `timed_out`) |
| `totalSeconds` — run time, waits included, a day above `waitSeconds` so a run can finish after its longest wait | 31 days | `limit.totalTime` (run `timed_out`) |
| `waitSeconds` — one delay, wait or approval | 30 days | `limit.wait` |
| `stepTimeoutSeconds` — a step's timeout when its `options.timeout` isn't set | 60 s | `step.timeout` (retried) |
| `httpMaxTimeoutSeconds` — the most any step's timeout can be | 300 s | `step.timeout` |
| `retries` — when neither the step nor the workflow sets them | 3 | |

Three more fields of `Limits` apply to HTTP steps and webhooks:

- `httpTimeoutSeconds` (30 s): an HTTP step times out after its own `timeout`
  setting, else `options.timeout`, else this, and never after
  `httpMaxTimeoutSeconds`.
- `httpResponseBytes` (10 MB, `limit.response`): the tenant's cap on an HTTP
  response. `maxResponseBytes` on `builtInHandlers` sets a lower cap for the
  whole runtime; the smaller one applies.
- `webhookToleranceSeconds` (300 s): pass `toleranceSeconds` to
  `createWebhookHandler`, as a number or a function of the tenant ID, since
  the handler runs before a run exists. Webhook payloads over 1 MB are refused
  with 413 by the handler's own `payloadBytes`, and again by the tenant's
  `payloadBytes` when the run starts.

Change the others for every tenant or per tenant:

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';

const runtime = createRuntime({
  storage: new MemoryStorage(),
  queue: new MemoryQueue(),
  limits: (tenantId) => (tenantId === 'acme' ? { stepsPerRun: 2_500, activeSeconds: 3_600 } : {}),
});
```

A workflow's own `settings.limits.activeSeconds` and `totalSeconds` can lower
these, never raise them. Every limit's error names it — `limits.stepsPerRun`,
say — and how to raise it, and a test holds each at its default.

A run that reaches a limit also records a `limit.reached` event, with the
limit's code as `data.limit` and the step as `nodeId`, once per limit
per save; `kw.events{type=limit.reached}` counts them. The limits checked
before a run exists — `payloadBytes`, `definitionBytes`, and the webhook's
timestamp tolerance — refuse the call instead, with `LimitError` (413 at a
webhook) or 401, since there is no run to record an event on.

**For each and `stepsPerRun`.** A For each of up to 1,000 items with every
pass counted can reach the 500-step limit; `limit.steps` says so and names
`countLoopIterations`. Which default should win is an open product decision;
until it's made, raise `stepsPerRun` or turn `countLoopIterations` off.

A finished For each keeps its results once, in its output (stored as a blob
past `inlineOutputBytes`), and its step record lists each item's index and
status. A step loads only the blobs its own settings read; another step's
large output stays `{ $ref }` in its scope.

## Inbound rate limits

Webhook deliveries, resume tokens and decisions, and app events can be limited
per tenant before anything is read or queued. Pass a limiter as the
runtime's `inboundLimit`: `postgresInboundLimiter` counts requests per tenant
and kind in one-minute windows in the `inbound_counts` table, shared by every
instance.

```ts
import { createRuntime } from '@kraftwizard/workflow-core';
import { postgresInboundLimiter, postgresQueue, postgresStorage } from '@kraftwizard/workflow-core/postgres';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const runtime = createRuntime({
  storage: postgresStorage(pool),
  queue: postgresQueue(pool),
  // A webhook burst from one tenant gets 429s; the others aren't affected.
  inboundLimit: postgresInboundLimiter(pool, { perMinute: (r) => (r.kind === 'webhook' ? 600 : 120) }),
});
console.log(typeof runtime.inbound);
```

A refused webhook gets `429` with `Retry-After`; `resumeWait`, `decide` and
`emit` throw `RateLimitError` (`rate.limited`, `retryAfterSeconds`), which
your endpoint turns into the same 429. For your own endpoints that start
runs, call `runtime.inbound({ tenantId, kind: 'start' })` first.
`memoryInboundLimiter` does the same in one process. A gateway in front of
your app can do this job instead.

## Measured throughput

The Phase B load test (`bench/load-test.mjs`), run on 28 October 2026. Results are in
`bench/results/2026-10-28.json` in the package's source.

**Hardware and settings:** Apple M4 (10 cores), 16 GB, macOS (Darwin 25.6.0),
Node v22.23.2, PostgreSQL 16.11 from Homebrew on the same machine over a unix
socket, stock settings with `fsync` on and `max_connections` 100, a `pg` pool
of 40. One worker process. Treat the numbers as this machine's; a networked
database adds a round trip to every query.

### Fair queuing

One tenant queued 100,000 jobs (11,703 jobs/s, 8.5 s, through the adapter so
ranks are real), and workers had already worked through 500 of them. Then a
second tenant queued 10. Eight workers leasing 20 jobs at a time:

| | Result |
|---|---|
| Big-tenant jobs leased before all 10 small-tenant jobs were | 60 |
| Time until all 10 small-tenant jobs were leased | 4.6 ms |

The small tenant waited for 60 jobs, not 99,500.

### Dequeue time against backlog

Leasing 10 jobs from a backlog shared by 50 tenants, with a per-tenant cap,
100 times at each size:

| Backlog | p50 | p95 | max |
|---|---|---|---|
| 1,000 | 0.40 ms | 0.78 ms | 1.18 ms |
| 10,000 | 0.38 ms | 0.55 ms | 0.96 ms |
| 100,000 | 0.36 ms | 0.51 ms | 0.97 ms |

Flat: leasing reads the next jobs from the `(rank, seq)` index, whatever the
backlog.

### End to end

5,000 runs from 20 tenants, each run a trigger and three logic steps (Set
variable, If, Transform: no outside calls), started up front, then worked
through by one process with `tenantConcurrency` equal to its concurrency:

| Concurrency | Runs started/s | Runs finished/s | Steps/s | Run time p50 | p95 | Succeeded | Lost |
|---|---|---|---|---|---|---|---|
| 8 | 3,310 | 1,228 | 4,913 | 2.78 s | 3.34 s | 5,000 | 0 |
| 32 | 3,448 | 2,268 | 9,073 | 1.40 s | 1.77 s | 5,000 | 0 |

Run time is from the first step to the last, so it includes waiting behind the
other 4,999 runs. These steps do no I/O, so this is the runtime's own ceiling
on this machine: real workflows are bounded by the APIs their steps call.

### Limits

| Check | Result |
|---|---|
| 1,000,000-byte trigger payload | succeeded (32.5 ms) |
| 1,000,001 bytes | refused: `limit.payload` |
| 200 KB step output | kept inline (18.8 ms) |
| 600 KB step output | stored by reference (35.5 ms) |
| For each over 400 items, one-step body | succeeded (674.9 ms) |
| For each over 1,000 items, one-step body | **failed: `limit.steps`** (1,412.7 ms) |

**A known conflict between two defaults.** A For each accepts 1,000 items
(`loopItems`), but every step its body runs counts toward the 500 steps a run
may execute (`stepsPerRun`). So with the defaults, a For each with a one-step
body fails with `limit.steps` before item 500 — and with a two-step body,
before item 250. Which default should change awaits a decision. Meanwhile a
host can choose either way per tenant: turn `countLoopIterations` off, so only
a loop's first pass counts toward `stepsPerRun` and later passes count toward
`loopStepsPerRun` (50,000) instead, or raise `stepsPerRun` for
tenants who need long loops:

```ts
import { createRuntime, DEFAULT_LIMITS, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';

const longLoops = new Set(['acme']);
const runtime = createRuntime({
  storage: new MemoryStorage(),
  queue: new MemoryQueue(),
  // Room for a two-step body over 1,000 items, plus the run's other steps.
  // Or: { countLoopIterations: false }, so only the first pass counts.
  limits: (tenantId) => (longLoops.has(tenantId) ? { stepsPerRun: DEFAULT_LIMITS.loopItems * 2 + 50 } : {}),
});
```

### Re-running it

```bash
npm run build -w @kraftwizard/workflow-core     # the test runs the built package
npm run load-test -w @kraftwizard/workflow-core # about two minutes; add -- --quick for a smaller run
```

It uses `KW_PG_URL` if set; otherwise it starts a throwaway cluster from the
local PostgreSQL install (`KW_PG_BIN`, Homebrew's `postgresql@16`, or
`pg_config`) and deletes it afterwards. Results go to
`bench/results/<date>.json` with the machine they came from. Run it on your
own hardware and database settings before relying on these numbers.

### Many worker processes

`bench/workers.mjs` runs three-step runs across 20 tenants with 1 to 16 worker
processes on one database (10 jobs each at once), and samples how many
statements touching the queue's shared rows wait on a lock. Point
`KW_PG_URL` at PgBouncer to run it through one, with `KW_PG_DIRECT_URL` for
`migrate()`.

**No lock waits at any count.** Each enqueue used to take its rank by writing
the tenant's row in `queue_tenants`, so concurrent saves for a tenant queued
behind that row lock. At 8 processes that was 12 waits per sample, and
throughput fell from 672 to 506 runs a second. Now the rank is read: one past
the tenant's highest rank still queued, never behind the floor, through the
`jobs (tenant_id, rank)` index. Enqueues never wait on each other, and
`queue_meta`'s floor is written only once it falls 64 ranks behind. On a
10-core laptop with PostgreSQL 16, shared with other work (load averages 7–44
during the runs):

| Processes | Steps that take no time | Steps that wait 50 ms, as API calls do | The same, through PgBouncer |
|---|---|---|---|
| 1 | 775 | 84 | 75 |
| 2 | 1,055 | 154 | 135 |
| 4 | 886 | 308 | 170 |
| 8 | 955 | 449 | 149 |
| 12 | 751 | 563 | 205 |
| 16 | 744 | 593 | 359 |

The figures are runs per second, with zero lock waits in every cell.

- **Steps that wait on I/O,** as most workflow steps do: more processes keep
  adding throughput past 8. The queue no longer stops it.
- **Steps that take no time:** the database's CPU, on the same machine as the
  workers, is the limit from about 2 processes.
- **Through PgBouncer** (transaction pooling, a pool of 60), the run was noisier:
  the machine's load reached 44 while it ran.

Scale the database with the workers, and watch `pg_stat_activity`.

## When to swap the queue backend

The queue is an adapter: anything that implements `QueueAdapter` and
passes `describeQueueConformance` can replace the Postgres one, while runs stay
in Postgres. Consider it when:

- **Sustained backlogs far beyond what was measured** — millions of due jobs
  for long periods, rather than bursts that drain. Dequeue time was flat to
  100,000; it wasn't measured beyond.
- **Many processes contending.** Every lease updates the one `queue_meta` row,
  and capped tenants take advisory locks, so dozens of worker processes
  leasing at high rates contend on them. One process at concurrency 32
  reached 9,073 steps/s; if you need several times that, measure, then
  consider a dedicated queue.
- **The queue load hurts the database.** Queue churn and vacuum compete with
  run history and your own tables. A separate Postgres for the queue (its own
  pool, the same adapter) is the first step.
- **Cross-region workers**, or a queue your platform already runs and
  operates.

The adapter must keep the contract: IDs-only jobs, leases that expire and are
extended, fair order across tenants, the per-tenant and per-workflow caps, and
delayed jobs ([adapters](adapters.md#queue)).
