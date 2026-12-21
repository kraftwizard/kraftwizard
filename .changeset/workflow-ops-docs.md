---
"@kraftwizard/workflow-core": patch
---

Operations.

- **Postgres queue.** A dequeue moves the queue's rank floor only once it is 64 ranks behind, so worker processes no longer all wait on one row. A tenant that rejoins the line lands up to 64 places earlier.
- **New docs:** `docs/support.md`, with the Node, Postgres, React and browser versions supported; `docs/runbooks.md`, for a stuck queue, expired leases, a stuck run, restoring from backup and schema upgrades; how step settings become form schemas; and multi-process numbers.
- **Benchmark:** `bench/workers.mjs` runs many worker processes, through PgBouncer if wanted.
- **Format snapshot.** `spec/format-snapshot.json` is a snapshot of the format, and a test guards it: removing anything fails, and anything new needs the snapshot updated on purpose.
- `THIRD_PARTY_NOTICES.md` and the threat model now name the real dependencies.
