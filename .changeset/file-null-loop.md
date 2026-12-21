---
'@kraftwizard/forms-components': patch
---

A file field whose value is not a list — `null` from a database record, say — no longer freezes the page: it made a new empty list on every render, which re-ran the preview effect, which re-rendered, without end.
