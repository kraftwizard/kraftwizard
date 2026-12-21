---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': minor
---

Error outputs on any step: a connection with `"port": "error"` is the run's path when the step fails for good, with `{ error: { code, message } }` as the step's output. The editor shows an "On error" handle on every step but the trigger.

Definitions now declare the features added after v1 that they use in `requires` (e.g. `["errorOutputs"]`), kept up to date by `migrate()` and the editor; a runtime refuses a definition that requires a feature it doesn't know, so an older runtime never runs it wrongly. `FEATURES`, `featuresUsed()` and `isFeature()` are exported.
