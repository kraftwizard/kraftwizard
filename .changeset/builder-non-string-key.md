---
'@kraftwizard/forms-builder': patch
---

A `licenseKey` that isn't a string no longer leaves the designer "checking" for good. A number or an object from plain JavaScript threw inside `verifyLicense`, so the check never settled and the designer showed neither the watermark nor KraftWizard's branding; `verifyLicense` now answers `unlicensed` ("The licence key is not a string") for any such value, and a check that fails for any reason ends as `unlicensed`.
