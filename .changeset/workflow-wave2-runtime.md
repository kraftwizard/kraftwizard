---
"@kraftwizard/workflow-core": minor
---

Durability and limits: approval tokens, delayed jobs, run state, templates and joins.

- **Approval tokens leave events.** The new `deliverApproval` option receives an `ApprovalDelivery` once the wait is saved: `kind` (`requested`, `reminded` or `escalated`), the run and step, and `to` — each approver with their own single-use token and, with `approvalLink`, approve and reject links. Events never carry a token or a link. **Breaking:** `approval.requested`, `approval.reminded` and `approval.escalated` no longer carry `token`, `tokens`, `links` or `approverLinks` for live subscribers; send links from `deliverApproval`. Every token is now bound to its approver: `resumeWait` records the decision, in the step's output and in the audit log, as the approver the token was sent to, never the payload's `by`. `createTestRuntime` collects deliveries in `approvals`, and `tokenFor(nodeId, approver?)` returns one.
- **Delayed jobs in their own table.** Postgres schema version 5 adds `timers`: a job not yet due waits there and moves into the fair line when it comes due, so a dequeue reads only due jobs. A million delayed jobs leave a dequeue under a millisecond, where it was 79 ms; a test holds it under 15 ms. Upgrading moves the delayed jobs.
- **Run state.** The new `stateBytes` limit (16 MB) fails the step, or the For each, that would take a run's saved data over it (`limit.state`), without keeping its output. A finished For each stores its results once, in its output — by reference past `inlineOutputBytes` — and `steps[id].iterations` lists each item's `index` and `status` only. A step loads only the blobs its settings read.
- **Templates and definitions.** The new `renderMs` limit (1 s) is one time budget for all of a step's templates, its handler's `render` and `value` included (`step.template`). The new `definitionBytes` limit (2 MB) refuses a larger definition at `start` and `activate` (`limit.definition`).
- **Defaults.** `outputBytes` is now 12 MB, above `httpResponseBytes`, and `totalSeconds` 31 days, above `waitSeconds`. Every limit's error names it, and how to raise it; `limit.steps` names `countLoopIterations`. A test holds each limit at its default.
- **Parallel joins at run time.** A step reached a second time in a run, outside a loop and not as a retry or a resume, fails the run with `parallel.join` instead of running again. This catches the graphs `validate()` can't see.
- **Observability.**
  - `runtime.liveness()` (worker loops alive) and `runtime.readiness({ timeoutMs })` (storage and queue answer) sit beside `health()`, which now has `warnings`: `sweep.stale` when no `sweep()` has run for 15 minutes, `sweep.unsupported` for adapters with neither an outbox nor sweeping.
  - `Metrics.gauge` receives queue depth, open runs by status and per-tenant lag, from `runtime.observe()` and from `work({ metricsEveryMs })`. These come from the new optional `StorageAdapter.openRuns` and `QueueAdapter.tenantLag`, which the memory and Postgres adapters have.
  - `Tracer.startSpan` takes `{ parent, startTime }`. Step spans are children of their job's, and a `kw.run` span covers each run.
  - `otelTracer(api)` and `jsonLogger()` are new in `./ops`. A step's log lines carry `tenantId`, `runId`, `workflowId` and `stepId`.
