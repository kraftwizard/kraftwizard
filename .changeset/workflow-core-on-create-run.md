---
'@kraftwizard/workflow-core': minor
---

Storage adapters take `onCreateRun`, a host's own write in the step that creates each run, so a count against a plan can't be lost to a crash between the run and the count.

- **Postgres:** `postgresStorage` and `postgresAdapters` call it in the transaction that creates the run, with that transaction's connection as `tx`. What it writes commits with the run or not at all. With row-level security, `tx` is scoped to the run's tenant.
- **Memory:** `MemoryStorage` takes it too, with no transaction.
- **When it's called:** once for each run created, with the run (`hostRef` included) and its first events, `run.queued` first. It isn't called for a repeated delivery that finds an earlier run.
- **If it throws:** no run and no job are created, and `start()` throws its error.
- **New types:** `CreatedRun`, `CreateRunHook` and `PostgresStorageOptions`.
- **New test suite:** `describeCreateRunConformance` in `./testing`, for a host's own adapter.

Nothing changes for an adapter or a runtime that doesn't use it.
