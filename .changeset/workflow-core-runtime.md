---
'@kraftwizard/workflow-core': patch
---

Adds the runtime: `createRuntime()` over storage, queue and credentials adapters, running a run a step at a time with durable state, retries with backoff and jitter, timeouts, waits with exactly-once resume tokens, For each, limits, secret redaction, schedules in time zones, app events, the error path and run history. In-memory adapters, signed webhooks, the built-in step handlers that call outside services (`@kraftwizard/workflow-core/steps`, server-only) and testing utilities with the adapter conformance suite (`@kraftwizard/workflow-core/testing`).
