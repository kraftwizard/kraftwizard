---
'@kraftwizard/forms-core': patch
---

A field put back as it started is no longer dirty; keys of the initial values that no field holds (an edited record's `id`) are kept and submitted rather than dropped; `clearField` empties a field as its type does (`[]`, `false`) instead of writing `''`; and clearing a choice no longer selects its first option.
