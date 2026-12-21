---
'@kraftwizard/workflow-core': patch
---

Adds the Postgres reference adapters at `@kraftwizard/workflow-core/postgres`: `postgresStorage`, `postgresQueue` and an idempotent `migrate()`. Self-hosting needs only Postgres; `pg` is an optional peer dependency. Fair queuing across tenants, per-tenant and per-workflow caps, leases with `SKIP LOCKED`, and optimistic-concurrency saves; both pass the adapter conformance suite.
