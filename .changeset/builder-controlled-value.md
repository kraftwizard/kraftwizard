---
'@kraftwizard/forms-builder': minor
---

`<FormBuilder value={schema}>` controls the designer. Each new `value` the host passes is shown as one step in the user's undo history, without being reported back through `onChange`, and a `value` equal to the form shown changes nothing, so passing back what `onChange` reported is free. With only `initialSchema`, a host's update to the same form was dropped and opening another form wiped the user's undo history. The store's new `applyExternal(schema)` does the same for a host that holds the store.
