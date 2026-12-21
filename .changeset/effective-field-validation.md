---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Validate and submit what the conditions put on screen.

The renderer and the form store read a field's conditions differently. The
renderer merged `setProps` overrides into what it drew; the store validated the
static props and looked only at visibility. So a rule that required a field
showed an asterisk and never validated it; a rule that relaxed a required field
still blocked submit; a required field a rule disabled ("disable Shipping
address when Same as billing is ticked") blocked submit with an error on a
control nobody could edit; and a value typed into a field that a rule later
hid — an SSN, before the user switched country — was still submitted.

Both now read a field through the same `resolveFieldState`:

- `setProps` drives validation: `{ required: true }` requires the field,
  `{ required: false }` lifts a requirement (a declared `required` rule
  included), and props such as `min` or `pattern` bring the type's rules.
- A disabled field is not validated, as in HTML; its value is still submitted.
  A field disabled in its props starts disabled, and an `enable` rule (or
  `setProps: { disabled: false }`) can now enable it — before, the static prop
  always won.
- A hidden field's value is left out of the payload, as are a hidden section's
  fields and a repeater item field hidden in that item. The new
  `settings.submitHiddenFields: true` submits them anyway.
