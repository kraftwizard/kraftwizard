---
'@kraftwizard/workflow-core': patch
---

Postgres: processes starting on an empty database at once take turns, as the docs said, however long the first migration takes. Waiting for a turn fell under `lockTimeoutMs`, so the others failed with `55P03` (canceling statement due to lock timeout) once a migration took longer than it; it now bounds only the migration's own table locks.

A first migration that finds the schema made under it at the same moment, by something that doesn't take its turn (an older runtime, a host's own `CREATE SCHEMA`), reads the version again and carries on, instead of failing with `23505`.
