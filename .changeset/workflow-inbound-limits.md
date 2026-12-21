---
'@kraftwizard/workflow-core': minor
---

Inbound rate limits: the runtime's `inboundLimit` hook limits webhook deliveries, resume tokens and decisions, and app events per tenant before anything is read or queued. A refused webhook gets 429 with `Retry-After`; `resumeWait`, `decide` and `emit` throw `RateLimitError`. `memoryInboundLimiter` works in one process and `postgresInboundLimiter` (`./postgres`, schema version 2: an `inbound_counts` table) across instances; `runtime.inbound()` checks a host's own endpoints.
