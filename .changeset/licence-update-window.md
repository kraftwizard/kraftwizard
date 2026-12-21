---
'@kraftwizard/forms-builder': patch
---

The licence's 12-month update window is enforced, without disabling anything: each build carries its release date, and a key whose `updatesUntil` is earlier than the installed version's release date reads as unlicensed (watermark and console notice, naming the dates and how to renew). Versions released inside the window stay licensed for good. `verifyLicense` accepts a `releaseDate` option.
