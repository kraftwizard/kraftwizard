---
'@kraftwizard/forms-core': patch
---

`$()` in a computed expression reads a field by its `id` or its `name`; it read by key only, so `$("f1")` for a field named `price` was undefined.
