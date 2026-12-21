---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': patch
---

A Run workflow step (`flow.subworkflow`) runs another workflow as a step: it starts a run with the input its lines build, pinned to the version chosen (`active`, or a number through the new `loadWorkflow` option), waits for it without holding a worker, and continues with its output. The started run carries `parent`; the step's record carries `childRunId`. A failure of the started run fails the step with `subworkflow.failed`, which the step's error output or Continue can catch; a timeout cancels it (`subworkflow.timeout`), and so does cancelling the run. Calls nest at most `subworkflowDepth` (5) deep (`limit.depth`). Definitions that use it list `subworkflows` in `requires`. The run inspector links a Run workflow step to the run it started and a started run to its parent; the editor lists workflows from the `workflows` data source.
