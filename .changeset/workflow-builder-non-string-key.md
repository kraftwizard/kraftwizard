---
'@kraftwizard/workflow-builder': patch
---

The shared `verifyLicense` reports a licence key that isn't a string (a number or an object from plain JavaScript) as unlicensed. It threw on one, although it promises never to throw, so the licence check never settled.
