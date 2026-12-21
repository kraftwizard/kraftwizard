---
'@kraftwizard/workflow-core': patch
---

Adds `runtime.decide(tenantId, runId, decision, { by })` to decide a waiting approval from the host's own UI by run ID, once, without a link token. Run lists can filter by trigger type (`RunFilter.trigger`), in both reference adapters.
