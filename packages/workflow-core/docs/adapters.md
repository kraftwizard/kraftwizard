# Writing adapters

The runtime talks to the world through adapters: **storage** (runs, events,
definitions, schedules), the **queue** (which step runs next, and where), and
**credentials** (secrets and app connections). Memory and Postgres versions of
storage and the queue ship with the package; credentials are always yours.

Write your own storage or queue when your platform has a better home for them
— DynamoDB, a managed queue, your existing job system. The contract below is
what the runtime relies on, and the conformance suites in
`@kraftwizard/workflow-core/testing` check it. The memory adapters
(`src/runtime/memory.ts`) are the shortest reference; the Postgres ones
(`src/postgres/index.ts`) show the same contract under concurrency.

## What every adapter keeps

- **Tenants apart.** Every call that takes a `tenantId` reads and writes only
  that tenant's data. A run ID, a blob reference or a definition hash from one
  tenant never finds anything for another. Three calls are across tenants by
  design: `findTokenWait` (the token says whose run it is), `dueSchedules`
  (the scheduler serves every tenant) and `claimOnce` (keys are global).
- **JSON in, equal JSON out.** Everything stored is plain JSON. Return copies:
  the runtime mutates the objects it gets back, and must not change what's
  stored by doing so. Postgres can't store U+0000 in text; the reference
  adapter stores it as U+FFFD.
- **The injected clock.** Adapters that compare times (dedupe windows, leases,
  due jobs, claims) take a `Clock` and use `clock.now()`, never the system
  time directly. The conformance suites and `createTestRuntime` pass a fake
  one.
- **At least once, made safe.** A job can be delivered twice, and two workers
  can load the same run. The runtime stays correct because a run is saved only
  if nobody saved it first (`rev`). An adapter needn't be exactly-once, but
  `saveRun`'s check must be atomic.

## Storage

`StorageAdapter`, method by method:

| Method | Contract |
|---|---|
| `putDefinition(tenantId, hash, definition)` | Stores a definition by content hash. Idempotent: the first write for a `(tenant, hash)` wins. |
| `getDefinition(tenantId, hash)` | The definition, or `null`. |
| `createRun(run, state, events, dedupeMs, jobs?)` | Stores a new run with `rev: 1` and its first events, atomically. If `run.idempotencyKey` is set and the tenant has a run of the same workflow with that key queued within `dedupeMs` of now, store nothing and return `{ run: thatRun, created: false }`. Two concurrent calls with one key must create one run (the Postgres adapter takes an advisory lock on the key). |
| `getRun(tenantId, runId)` | `{ run, state, rev }`, or `null`. |
| `saveRun(stored, events, jobs?)` | **Optimistic concurrency.** If the stored `rev` still equals `stored.rev`: write `run` and `state`, increment `rev`, append `events`, and replace the run's wait-token hashes with those of `run.waiting` and every wait in `run.waits` — all atomically — and return `true`. Otherwise change nothing and return `false`. Don't change `stored.rev` yourself; the runtime does. |
| `listRuns(tenantId, filter, { cursor, limit })` | Newest first (by creation), at most `limit`, with an opaque `cursor` for the next page while there is one. Paging must stay stable while new runs arrive. |
| `countRuns(tenantId, filter)` | How many runs match. |
| `listEvents(tenantId, runId)` | The run's events in the order they were saved. |
| `findEventWaits(tenantId, eventType)` | Every wait of kind `event` whose `event.type` is `eventType`, in `run.waiting` or `run.waits` of an unfinished run — a parallel run's waits while it still runs included — as `{ runId, wait }`, one entry per wait. |
| `findTokenWait(tokenHash)` | `{ tenantId, runId }` of the run whose current wait — `run.waiting` or one in `run.waits` — holds this token hash, or `null`. Only current waits: a saved run without the hash no longer matches. |
| `multipleWaits` | `true` once the two lookups above read `run.waits`. Without it, a parallel branch that starts waiting while another branch runs fails with `parallel.waits`, rather than wait where nothing would find it. The conformance suite checks it when it's set. |
| `outbox?` | Optional. The queue this storage writes jobs into in the same transaction as `createRun` and `saveRun`. When it is the runtime's own queue, those calls get `jobs: { enqueue, ack? }`: queue every job of `enqueue` (and ack `ack`, the job whose work the save records, if its lease is still that one) in the same transaction as the save — and none of it when the save loses. See [the outbox and the sweeper](#the-outbox-and-the-sweeper). |
| `stuckRuns?({ quietBefore, limit })` | Optional; `runtime.sweep()` needs it. Up to `limit` runs, across tenants, that may have lost their job: queued or running runs last saved before `quietBefore`, and unfinished runs with a pending wait whose `resumeAt` or `deadline` is before it. |
| `openRuns?()` | Optional; `runtime.observe()` reports it. How many runs are queued, running, waiting and paused, across tenants, as `{ queued?, running?, waiting?, paused? }`. |
| `deleteRuns(tenantId, filter)` | Deletes matching runs with their events, token hashes and blobs; returns the count. **Without `filter.status`, only finished runs** (`FINAL_STATUSES`) are deleted. |
| `putBlob(tenantId, runId, data)` | Stores a large output's JSON text; returns a reference. |
| `getBlob(tenantId, ref)` | The text, or `null` (also for another tenant's ref). |
| `deleteBlob?(tenantId, ref)` | Optional. Removes one blob. Without it, a blob the runtime replaces stays until its run is deleted. |
| `setActivation(activation)` | Stores the active version of a workflow; with `definitionHash: null`, removes it. |
| `getActivation(tenantId, workflowId)` | The activation, or `null`. |
| `findEventListeners(tenantId, eventType)` | Activations whose definition's trigger is `trigger.event` with `settings.event === eventType`, and those whose `activation.event` is `eventType` — a custom trigger's. |
| `putSchedule(schedule)`, `deleteSchedule(tenantId, workflowId)` | Upsert and remove a workflow's schedule. |
| `dueSchedules(now, limit)` | Schedules with `nextAt <= now`, across tenants, earliest first. |
| `advanceSchedule(tenantId, workflowId, fromNextAt, toNextAt)` | Compare and set: move `nextAt` only if it still equals `fromNextAt`, and return whether it did. This is what makes a tick fire once however many workers see it. |
| `claimOnce(key, ttlMs)` | `true` the first time a key is claimed, and again once `ttlMs` has passed; otherwise `false`. |
| `bump?(key, by, ttlMs)` | Optional; throttles and debounce need it. Adds `by` (0 just reads) to a counter and returns its new value, atomically across workers; a counter not bumped for `ttlMs` starts again from 0. Keys start with the tenant ID and U+0001: `deleteTenant` removes them. |
| `exportTenant?(tenantId)` | Optional. Everything stored for the tenant as `TenantData`. `runtime.exportTenant` needs it. |
| `deleteTenant?(tenantId)` | Optional. Removes every row and blob of the tenant: runs, events, tokens, blobs, definitions, activations, schedules. `runtime.deleteTenant` needs it. |

`RunFilter` is `{ workflowId?, status? (one or a list), mode?, version?, from?,
to?, ids?, subject?, replays? }`, with `from` and `to` inclusive ISO times
compared with `queuedAt`, `ids` the runs by ID, `subject` the runs whose
`run.subjects` include that key, and `replays: false` leaving out runs with
`replayOf` or `rerunOf` (they aren't metered). The conformance suite checks
each, in `listRuns`, `countRuns` and `deleteRuns`.

## Queue

A job is IDs only — `{ id, kind, tenantId, runId, waitId?, workflowKey?,
workflowCap? }` — never a payload; the run's state is in storage.

| Method | Contract |
|---|---|
| `enqueue(job, runAt?)` | Adds a job due at `runAt` (ms since epoch, by the clock) or now. Without an `id`, make one. With an `id` that exists, replace that job. |
| `dequeue({ limit, leaseMs, tenantCap? })` | Leases up to `limit` jobs that are due and not leased (or whose lease has expired), in **fair order** — a job with `priority` 1 up to `PRIORITY_PLACES` (64) places earlier, and -1 that many later, if the queue supports priority; one that doesn't simply ignores it. Each gets a new `lease` token, its lease ends `leaseMs` from now, and `deliveries` goes up by one. Skip a tenant once it has `tenantCap(tenantId)` live leases, and a `workflowKey` once it has `workflowCap` live leases. Two concurrent dequeues never lease the same job. |
| `tenantFilter` | `true` once `dequeue` honours `tenants: { only?, except? }` — lease only those tenants' jobs, or none of those tenants' jobs. A runtime with dedicated `pools` refuses to start workers without it. |
| `ack(job)` | Removes the job, if `job.lease` is still its lease. |
| `release(job, runAt?)` | Clears the lease and makes the job due at `runAt`, if `job.lease` is still its lease. |
| `extend(job, leaseMs)` | Moves the lease's end to now + `leaseMs` if the lease is still this one and hasn't expired; returns whether it did. |
| `stats()` | `{ due, delayed, leased, oldestDueMs, expiredLeases }`: due and not leased, not yet due, under a live lease, how long the oldest due job has waited (or `null`), and leases past their end. |
| `deleteTenant?(tenantId)` | Optional. Removes all the tenant's jobs, leased or not, and its fair-queuing state; returns how many jobs. |
| `tenantLag?(limit)` | Optional; `runtime.observe()` reports it. The `limit` tenants whose oldest due, unleased job has waited longest, longest first, as `{ tenantId, due, oldestDueMs }`. |
| `jobsFor?(tenantId, runId)` | Optional; `runtime.sweep()` needs it. Every job of the run — due, delayed or leased — as `{ kind, waitId? }`. |

## The outbox and the sweeper

The runtime saves a run, then queues the job that continues it. Done as two
calls, a crash or a failed enqueue between them leaves a saved run with no
job: a delay that never ends, an approval decided but never continued. And a
job whose ack fails after its save comes back and runs the next step a
second time.

- **With an outbox** (`storage.outbox === queue`), the runtime hands the jobs
  to the save itself, and the job being worked is acked in it too. State and
  queue can't disagree. The memory adapters do it when built together
  (`new MemoryStorage(clock, { outbox: queue })`, and `createTestRuntime`);
  the Postgres ones through `postgresAdapters`.
- **Without one**, the runtime saves, then enqueues, then acks — the weaker
  guarantee. A run left without a job is found by `runtime.sweep()`, which
  `work()` runs every `sweepEveryMs` when the storage has `stuckRuns` and the
  queue has `jobsFor`: a queued or running run quiet for 10 minutes with no
  job gets one, and so does a wait whose time passed 10 minutes ago. Each fix
  is a save, so a run that moved meanwhile is left alone. With neither the
  outbox nor those two methods, a stranded run stays stranded.

Either way a step runs **at least once**: a worker that dies inside a step
leaves it to run again, with the same idempotency key.

**Fairness.** A tenant with a large backlog must not starve one that
arrives later. The reference adapters use ranks: each tenant has a next rank;
an enqueued job takes it and increments it; a tenant whose rank has fallen
behind the highest rank leased so far restarts just after it; workers lease in
`(rank, enqueue order)`. Any design is fine if it passes the conformance
case — 200 jobs queued for one tenant and 3 for another, the second tenant's 3
are among the first 6 leased — and keeps dequeue time flat as the backlog
grows ([measured](postgres.md#measured-throughput)).

**Caps.** `tenantCap` counts live leases across all workers. Two
workers counting at the same moment must not both take the last slot; the
Postgres adapter holds a per-tenant advisory lock while it counts, and another
worker skips that tenant rather than wait.

## Credentials

`CredentialsAdapter` is always your own — your secrets store and the app
connections your users made. See [custom steps](custom-steps.md#the-credentials-adapter)
for an example and the auth kinds.

| Method | Contract |
|---|---|
| `secret(tenantId, name)` | The tenant's secret, or `undefined`. |
| `connection(tenantId, connectionId)` | The tenant's `Connection`, or `undefined` (the step then fails with `connection.missing`). |
| `refresh?(tenantId, connectionId)` | Refreshes an expired OAuth token, saves it and returns the connection. The runtime calls it when a token expires within 30 s, once per connection across every process: the process that claims the refresh (`claimOnce`) calls it, and the others wait up to 10 s for the new token. |
| `needsReauth?(tenantId, connectionId, reason)` | A connection failed authorisation; mark it and tell the person. |

There's no conformance suite for credentials adapters.

## Running the conformance suites

`describeStorageConformance` and `describeQueueConformance` register test
cases with your test framework's `describe`, `it` and `expect`, and
`describeDurabilityConformance` runs a runtime on a storage and queue pair
while saves, enqueues, acks and leases fail. They need a
factory that makes fresh, empty adapters on the clock they pass:

```ts
import { describe, expect, it } from 'vitest';
import { describeDurabilityConformance, describeQueueConformance, describeStorageConformance } from '@kraftwizard/workflow-core/testing';
import type { QueueAdapter, StorageAdapter } from '@kraftwizard/workflow-core';

declare const MyQueue: new (clock: unknown) => QueueAdapter; // your adapters

describeStorageConformance('MyStorage', (clock) => new MyStorage(clock), { describe, it, expect: expect as never });
describeQueueConformance('MyQueue', (clock) => new MyQueue(clock), { describe, it, expect: expect as never });
describeDurabilityConformance('my adapters', (clock) => ({ storage: new MyStorage(clock), queue: new MyQueue(clock) }), { describe, it, expect: expect as never });
```

- **Fresh per case.** Each case calls the factory again and assumes it starts
  empty, using tenants `t1` and `t2`. For a database, give each case its own
  schema, table prefix or namespace; the factory may be `async`. The Postgres
  adapters' own test does this (`src/postgres/postgres.test.ts`).
- **The clock.** The suite moves its clock by hand to test dedupe windows,
  lease expiry, delays and claims. Use it for every time comparison.
- **Optional methods.** Cases for `deleteBlob`, `exportTenant` and
  `deleteTenant` pass straight away when the adapter doesn't have them.
- **Jest and others.** The suite needs `describe(name, fn)`, `it(name, fn)` and
  an `expect` with `toBe`, `toEqual`, `toBeNull`, `toHaveLength`,
  `toBeGreaterThan`, `toContain` and `not`. The cast is there because each
  framework's `expect` type differs.

Then run your workflows' own tests on it: `createTestRuntime({ storage, queue
})` takes your adapters in place of the memory ones (its `settle()` moves the
clock only for a `MemoryQueue`; with your own, call `runtime.drain()`).

What the suites check today:

| Storage | Queue |
|---|---|
| Definitions by hash, idempotent and per tenant | A due job is leased to one worker at a time |
| Runs created and read per tenant | A tenant's jobs deleted, leased or not, and only theirs |
| A repeated idempotency key returns the first run within the window, and not after | An expired lease is re-delivered, and its old holder can't extend or ack it |
| Saves only when the revision still matches | A live lease extends |
| Runs listed newest first, filtered and paged | Delayed jobs wait until due; release sets a new time |
| Waits found by event type and by token hash | One tenant's backlog doesn't starve another |
| Blobs per tenant; one blob deleted | Tenant and workflow caps |
| A tenant exported as JSON, then deleted leaving nothing | `stats()` reports depth and age |
| Finished runs deleted with events and blobs; waiting ones only when asked | |
| Activations and event listeners | |
| A schedule moved forward once, however many workers try | |
| A key claimed once within its time to live | |

The suites don't test concurrency between processes; for an adapter backed
by a shared service, add your own tests of two workers dequeuing and saving at
once.
