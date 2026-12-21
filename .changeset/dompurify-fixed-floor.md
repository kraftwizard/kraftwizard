---
'@kraftwizard/sanitize-dompurify': patch
---

Require DOMPurify 3.4.16 or later.

The range was `^3.0.0`, which let an install keep any DOMPurify up to 3.4.15,
the releases covered by GHSA-p98j-92pf-mc4p and GHSA-6688-9rhm-gjv2. The range
now starts at the first release with both fixed.
