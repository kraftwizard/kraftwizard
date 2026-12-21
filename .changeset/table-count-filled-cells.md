---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

A table's `total: 'count'` counts the filled cells of a column of any type. It counted only cells that read as numbers, so a text, select or date column showed 0, and it counted an unticked box. Blanks follow the rule `required` uses, a number column counts only numbers, and a count shows as a plain number, without the column's decimals or unit.
