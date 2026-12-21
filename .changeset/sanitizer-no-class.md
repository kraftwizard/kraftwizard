---
'@kraftwizard/sanitize-dompurify': patch
---

The default profile no longer allows the `class` attribute: with it, HTML in a field could use the forms stylesheet's utility classes (`fixed inset-0 z-50`) to cover the page. `createSanitizer({ allowedAttributes })` builds one that allows them, if your HTML needs classes.
