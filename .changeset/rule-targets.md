---
'@kraftwizard/forms-core': patch
---

Honour a condition branch's `target`.

`ConditionalAction.target` is documented as the field a branch acts on, but
nothing read it: a rule on `country` with
`then: { action: 'hide', target: 'state' }` hid `country` itself, and a
required `state` the rule meant to hide still blocked submit.

`migrateSchema`, which the store, the renderer and the designer apply to every
schema, now moves each branch that names another field (by id, else name) onto
that field, after its own rules, so validation, rendering and `useField` all
read it as if it had been written there. A target naming the field it is on is
dropped as redundant. A target naming no field does nothing, and
`validateSchema` reports it. Rules that keep only an `else` branch now apply.
