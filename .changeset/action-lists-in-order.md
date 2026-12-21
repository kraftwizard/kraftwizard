---
'@kraftwizard/forms-core': patch
---

A field's actions run in list order, each finishing before the next starts — `[callApi, navigate]` no longer leaves the page before the request is made — and every debounced action on an event runs, not only the last.
