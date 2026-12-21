---
'@kraftwizard/forms-components': patch
---

Fix submit buttons, which never submitted.

`ButtonField` read its mode from a `type` prop while the schema type
(`ButtonProps.buttonType`), the registry default, all four builder templates and
every example passed `buttonType`. The key never matched, so every button in the
library fell back to `type="button"`: clicking a form's submit button did
nothing, no validation ran and `onSubmit` was never called. It now reads
`buttonType`.

Fix `SearchField` swallowing its validation error. It set `aria-invalid` and the
error border but never rendered the message, so a failed search field showed a
red outline with no explanation and exposed nothing to a screen reader. It now
renders the message with `role="alert"` and wires `aria-describedby`, matching
every other field.

Both were caught by a new table-driven suite that drives the value path of every
registered field type end to end — seeded value reaches submission, is visible
in the control, survives an edit, and blocks an empty required submit.
