---
'@kraftwizard/workflow-core': patch
---

`runtime.test()` now passes `onEvent` only its own run's events, never another run's or tenant's, and advances only its own run instead of draining the shared queue, so a test run never executes other tenants' work.
