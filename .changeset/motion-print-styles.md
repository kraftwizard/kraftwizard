---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-builder': patch
---

The stylesheet honours `prefers-reduced-motion` (animations and transitions, inline ones included, stop; the scroll to the first error is instant) and has print rules (no shadows or motion, fields not split across pages, no dismiss buttons or wizard navigation). The skeleton placeholder pulses twice instead of forever, and the panel's `shadow-kwf-sm` now exists. A progress bar's `color` colours its bar only — it was also applied as the field's text colour; the designer edits it as "Bar colour" and hides the generic Text Color for such types.
