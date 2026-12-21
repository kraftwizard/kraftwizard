---
'@kraftwizard/workflow-builder': patch
---

The canvas no longer loses an edit that lands while React Flow is still measuring a step. On a busy machine a step brought back by Undo could stay missing from the canvas, though the workflow had it; a setting typed in the inspector could show its old value on the step; and a deleted step could stay behind, selected, until the editor stopped with "Maximum update depth exceeded". The canvas now works out its steps from the workflow on every render, keeping React Flow's measurements only for a step that hasn't changed. No change to the API, and nothing more loads up front.
