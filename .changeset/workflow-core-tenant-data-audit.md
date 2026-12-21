---
'@kraftwizard/workflow-core': patch
---

Adds `runtime.exportTenant()` and `runtime.deleteTenant()`, with optional `exportTenant` / `deleteTenant` on storage adapters and `deleteTenant` on queues, implemented by the memory and Postgres adapters and covered by the conformance suite. Adds an `audit` option: one `kw.audit/1` event, naming the actor, tenant, target and time, for every run action, approval decision, activation and data export or deletion. Run actions accept an `Actor` or a user ID as `by`.
