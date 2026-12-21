---
'@kraftwizard/workflow-builder': patch
---

Connecting from the editor through a sign-in that leaves the page. `ConnectionsAdapter.request` and `onRequestConnection` get the asking step's `stepId` and `field`, and may resolve with `'pending'`; the field then says it's waiting. The new handle method `connectionReady({ stepId, field?, connection })` gives the step its connection when the person is back, after a new tab or a full-page redirect, as one undo step, and lists the connections again; `connection: null` ends the waiting.
