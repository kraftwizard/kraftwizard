---
'@kraftwizard/forms-components': minor
'@kraftwizard/forms-core': minor
'@kraftwizard/forms-builder': patch
---

Matrix answers are keyed so they stay put: rows and columns may be `{ value, label }`, so rewording a label keeps its answers; text, number and select cells are stored under their row (`{ row: { column: value } }`) instead of a flat `row-column` key, where "A-B" + "C" and "A" + "B-C" collided (flat keys saved earlier are still read); and a required matrix needs every row answered. Field types can say what counts as unanswered with the new `FieldTypeDescriptor.isEmpty`. The PDF export prints the labels of keyed rows and columns.
