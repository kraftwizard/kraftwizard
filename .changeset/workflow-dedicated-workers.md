---
'@kraftwizard/workflow-core': minor
---

Dedicated workers per tenant. The runtime's new `pools` names tenants pinned to workers of their own: `work({ pool })` and `drain({ pool })` serve only that pool's tenants, and workers without a pool never serve a pinned tenant. Queues take `tenants: { only, except }` in `dequeue` and declare `tenantFilter`; the memory and Postgres queues do, the conformance suite checks it, and a runtime with pools refuses a queue without it.
