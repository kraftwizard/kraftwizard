---
'@kraftwizard/forms-core': patch
---

Make `useField` work for named fields.

`useField(id)` found the field by `id` and then read `values[id]`, but values are
kept under the field's `name` (falling back to its id), and the README tells
authors to name every field. For any named field the hook's value stayed
`undefined` forever while `setValue` wrote under the name, and
`useField('email')` threw "not found". It also gave the input the id as its
`name`, turned a cleared or half-typed number into 0, bound checkboxes through
`value` instead of `checked`, and kept only the first option of a multiple
select.

`useField` now accepts a field's `id` or `name` and reads and writes the value,
error and touched state under the field's key. `inputProps` names the input by
that key, binds a boolean value through `checked`, stores a cleared number as
`null`, reads every selected option of a multiple select, and reflects
`required`, `disabled` and `readOnly` as the field's conditions leave them.
