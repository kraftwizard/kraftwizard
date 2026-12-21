---
'@kraftwizard/workflow-builder': patch
---

Settings the host fills. `webhookUrl({ workflowId, stepId, context })` gives each webhook trigger the address the host assigns: the trigger shows it read-only, with Copy, in place of its `path`. `hiddenSettings`, by step type, hides any setting the host fills itself; its value stays as it is.
