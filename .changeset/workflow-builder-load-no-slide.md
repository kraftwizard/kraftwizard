---
'@kraftwizard/workflow-builder': patch
---

On a narrow screen, the editor and the run inspector open in their own layout: the step library, the settings and the run's details no longer slide shut as the page loads. Both render at their widest first, so transitions now wait until they've measured themselves. Panels still slide when you open and close them. The run inspector's `0` key now resets its zoom, as its button says, and an editor on a phone no longer draws an empty box where its zoom buttons were.
