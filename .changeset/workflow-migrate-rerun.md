---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': minor
---

Move waiting runs and run again on the current version. `runtime.migrateRuns(tenantId, { workflowId, to, mapping, runIds, by })` moves waiting and paused runs to another version with a step-ID mapping — explicit and audited (`run.migrated`), never automatic; a run whose waiting, paused or looping steps aren't in the new version as the same kind of step stays on its version, with the reason. Moved runs record `migratedFrom`. `runtime.rerun(tenantId, runId, { by })` starts a failed run again with the same input on the active version; the new run records the run it repeats and its version in `rerunOf` (audited as `run.rerun`). The run inspector offers it with `onRerun` and shows both links. New guide: docs/workflow-versions.md.
