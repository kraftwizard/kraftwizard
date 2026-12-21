---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': patch
---

Flow control per workflow, in `settings.flow`: `priority` moves its jobs up to 64 places ahead or behind in the tenant-fair queue; `throttle` lets at most so many runs start per window, per key, holding the rest; `debounce` runs only the last of runs with one key that arrive close together; `batch` gathers the triggers of a window into one run with `{ items }`; and `steps` limits the steps that use a connection or a provider. Each shows in run events (`flow.throttled`, `flow.debounced`, `flow.batched`); test runs are never held. Storage adapters gain an optional `bump` counter and jobs an optional `priority`; the memory and Postgres adapters support both (Postgres schema version 3 adds `flow_counters` and `jobs.priority`). Definitions that use it list `flowControl` in `requires`; settings that can't be used are `flow.invalid`. The editor's workflow settings edit it.
