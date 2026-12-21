---
"@kraftwizard/workflow-core": minor
---

Postgres: a queue that scales with its workers, and optional row-level security.

- **No more enqueue lock.** An enqueue takes its fair rank by reading, not by writing a per-tenant row: one past the tenant's highest rank still queued, and never behind the floor. Concurrent saves no longer queue behind each other's `queue_tenants` row lock. The multi-process benchmark records zero lock waits from 1 to 16 worker processes, and with steps that wait on I/O, throughput keeps rising past 8. Schema version 6 adds the `jobs (tenant_id, rank)` index; `queue_tenants` is no longer written.
- **Row-level security.** `postgresAdapters(pool, { rowLevelSecurity: true })` runs every query in a transaction that names its tenant (`kraftwizard.tenant_id`), or says it scans every tenant (`kraftwizard.scope = 'all'`). `migrate(pool, { rowLevelSecurity: true })` adds forced policies on the tenant tables, so a tenant-scoped query can't touch another tenant's rows. The storage, queue and durability conformance suites also run with it on, as a role that isn't a superuser.
- **Benchmark.** `bench/workers.mjs` runs up to 16 processes, with I/O-bound steps (`KW_STEP_MS`) and through PgBouncer (`KW_PG_DIRECT_URL`).

**Migrating:** run `migrate()` for schema version 6 before the workers of this version start; it builds the new index concurrently. Row-level security is off unless you turn it on. To turn it on, run `migrate(pool, { rowLevelSecurity: true })` as the schema's owner, then connect the workers as a role that isn't a superuser and doesn't have `BYPASSRLS`, which skip every policy. The policies are forced, so they hold for the tables' owner too.
