---
'@kraftwizard/forms-builder': patch
---

New options, table columns and matrix rows and columns take the next free number instead of the count, so removing one and adding another no longer creates a second `col2` or `option2` sharing its data key; each editor also warns when two entries share a value.
