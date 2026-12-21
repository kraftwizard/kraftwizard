---
"@kraftwizard/workflow-core": minor
---

Metering, erasure, approval events and deciding by run, for multi-tenant hosts.

- **Metering.** `usage()` counts each production run once, never per step, retry or loop pass. Replays and re-runs are no longer metered: they are reported apart, as `replays`. `RunFilter.replays: false` leaves them out.
- **Erasure.**
  - `StartOptions.subjects` stores host keys of a run's data subjects on `run.subjects`, and the runs it starts carry them too.
  - `RunFilter` gains `subject` and `ids`.
  - `runtime.eraseSubject(tenantId, subject, by)` deletes every run of a subject, in any status, with its events, tokens and outputs, audited as `runs.deleted`.
  - Postgres schema version 6 adds `runs.subjects` and its index. The storage conformance suite checks both filters in `listRuns`, `countRuns` and `deleteRuns`.
- **Approval events** carry the `waitId` they belong to.
- **Deciding by run.** **Breaking:** `decide()` refuses a `by` that isn't one of the step's approvers, as a link's token is bound to its approver. `override: true` lets the host decide for them, and the audit records it.

**Migrating:**
- **`decide()` by run:** pass the deciding approver as `by`. A host that decides for someone else — an admin screen, a support tool — passes `{ by: { type: 'user', id }, override: true }` after checking that person may, and the audit records the override. Approval links are unchanged.
- **`usage()`:** production no longer counts replays and re-runs. Billing that relied on them being counted reads `replays` as well. The new field also means a check of the whole result (`toEqual`) needs it.
- **Postgres:** run `migrate()` for schema version 6 before the workers of this version start.
