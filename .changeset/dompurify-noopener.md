---
'@kraftwizard/sanitize-dompurify': patch
---

A link with a `target` always gets `rel="noopener noreferrer"`, whatever `rel` the HTML gave: a schema's `rel="opener"` let the opened page redirect the form's tab.
