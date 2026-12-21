---
'@kraftwizard/forms-core': patch
---

`useField(name).inputProps.id` is the form's DOM id for the field (its `idPrefix` and the field id), as the renderer gives its own fields, and `aria-describedby` names its error under that id. It was the bare field id, the same in two forms on one page, so a label could name the other form's input, and it never matched the label the form drew for the field. A custom field that builds its own label from `field.id` should take `inputProps.id` instead.
