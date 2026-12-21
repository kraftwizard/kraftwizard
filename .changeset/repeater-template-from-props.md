---
'@kraftwizard/forms-core': patch
---

Validate a repeater template given in `props.fields`.

`RepeaterProps.fields` is the documented item template, and the repeater
rendered it, but the store compiled only `children`: a required SKU written to
`props.fields` was never checked, so an empty line submitted, while the same
template under `children` was validated. `migrateSchema`, which the store, the
renderer and the designer all apply, now moves a repeater's `props.fields` to
`children` when it has none, so every reader sees one template.
