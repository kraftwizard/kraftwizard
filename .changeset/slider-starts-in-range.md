---
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-core': patch
---

Start a slider and a range inside their own limits.

Both started at 0 (a range at `{ min: 0, max: 100 }`) whatever their props: an
untouched "Age" slider with `min: 18` blocked submit with "Must be at least
18" and drew its thumb off the track, and a range with `min: 100` started
below its own minimum. A slider now starts at its `min` and a range spans its
`min` and `max`, in a repeater's items too; a field's own `defaultValue` still
wins.

A descriptor's `defaultValue` factory now receives the field's props (over its
`defaultProps`), and `resolveDefaultValue(descriptor, field)` passes them.
