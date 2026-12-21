---
'@kraftwizard/forms-core': patch
---

An answer of only spaces is blank: `required` refuses it, in the form and in `validateValues`, a computed field waiting on it with `blankWhen` stays blank, and a table's totals skip it. `"   "` passed `required`, and a cell of spaces counted in `count` and as 0 in `sum`, `avg` and `min`.
