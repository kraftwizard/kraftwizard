---
'@kraftwizard/sanitize-dompurify': patch
---

Require DOMPurify 3.5.0 or later.

Every release up to 3.4.18 is covered by GHSA-qm7q-q8h9-jg8q and GHSA-hrxw-jjj6-2g2j, where `SAFE_FOR_TEMPLATES` output can reassemble a template expression when it's parsed again. The range moves from `^3.4.16` to `^3.5.0`, so an install can't keep an affected release.
