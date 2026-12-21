---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': minor
---

Operators can continue a failed run past its failed step with an output they enter: `runtime.skip(tenantId, runId, { output, port, by })`, checked against the step's output schema (`OutputSchemaError`) and recorded as an audit event; the run inspector's Skip step action opens an output editor that checks it first (`onSkip`). Runs can be exported as one redacted JSON file for support: `runtime.exportRun()`, the pure `runExport()`, and the inspector's Export JSON button and `exportRun()` handle; every run now records `runtimeVersion`. `schemaIssues()` and `RUNTIME_VERSION` are exported.
