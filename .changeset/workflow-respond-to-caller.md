---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': patch
---

A webhook trigger can answer its caller with a step's output: with `respond: "step"`, `respondStep` and `respondTimeout` (1–30 s), `createWebhookHandler` waits for that step while workers run the run, then answers 200 with its output; 500 with the error code if the run fails first; 200 with the status if the run ends without it; or 202 with the run ID when time runs out. Every answer carries `x-kw-run-id`. The response body type gains an index signature for the output; `pollMs` sets how often it checks. Definitions that use it list `respondToCaller` in `requires`; a step that can't answer is `respond.step`. The editor offers the workflow's own steps for it.
