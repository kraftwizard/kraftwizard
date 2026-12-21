---
'@kraftwizard/workflow-builder': minor
---

`applyDefinition(definition)` on the editor's handle, and the element, replaces the whole workflow as one edit the person can undo, like any edit made in the editor. It marks the editor dirty and keeps the revision, so the host's own save saves it; nothing is saved, and a test run carries on. `setDefinition` still loads another workflow, resetting history.
