---
"@kraftwizard/workflow-core": minor
---

Schedules, retention and pruning, and more for running at scale.

- **Schedules.**
  - `runSchedules` claims due schedules a batch at a time, through the new optional `StorageAdapter.claimSchedules`, which the memory and Postgres adapters have. Workers running it at once share them out, and it starts up to 16 at once. A test starts 10,000 due at once, each once, across three workers.
  - A schedule whose run failed to start is retried once its 30-second claim runs out.
  - Fixes cron times on daylight-saving days in zones ahead of UTC, such as Sydney and Auckland: a skipped time runs at the matching time after the gap, and a repeated time runs once, the first time.
- **Retention and pruning.**
  - `runtime.pruneRuns({ olderThan, tenantId?, batch? })` deletes finished runs past an age, for every tenant or one, audited as `runs.deleted` per tenant.
  - `runtime.prune()` removes expired throttle, debounce and claim counters, and the blobs of finished runs that the run no longer refers to; `work()` runs it every `pruneEveryMs` (an hour).
  - New optional `StorageAdapter.prune` and `pruneRuns`.
- **App events.** `findEventWaits` takes the event's payload, so an adapter can return only the waits it matches. On Postgres, `emit()` no longer reads every run waiting for the event type; the match is indexed beside the type, and existing waits are backfilled by schema version 5.
- **Pause, cancel and batches.**
  - A pause during a running step keeps that step's result, and the step runs once.
  - A cancel, or any end, reaches a step running on another worker at its next lease heartbeat: the step is aborted and its job acked.
  - A batch item that couldn't be added keeps no claim, so its next delivery joins.
- **`migrateRuns`** applies the tenant's `allowedSteps`, refuses a mapping that sends two steps to one, and skips a run whose mapped step would land on a step it already has.
- **Env redaction.** `redactEnv` names the `env` values to redact like secrets.
