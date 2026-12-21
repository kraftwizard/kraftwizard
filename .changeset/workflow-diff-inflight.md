---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': minor
---

Compare versions and publish warnings. `diffDefinitions(a, b)` lists every step added, removed, changed — each setting by path — or only moved, connections added and removed, and changes to the workflow's own fields. `runtime.inFlight(tenantId, workflowId, definition)` names the steps waiting or paused runs sit at that a new version removes or changes, with how many runs wait at each and on which versions. In the editor, each version's Compare opens the diff against the draft or another version and can mark changed steps on the canvas; with the new `inFlight` prop, the publish dialog lists those waiting runs.
