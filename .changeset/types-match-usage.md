---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-builder': patch
---

Public types that rejected valid code: a condition's `value` is optional (`isEmpty` and `isNotEmpty` take none); `onChange` in `FieldComponentProps` is a method, so a component written for any value can be registered for a narrower type; a descriptor's `category` is optional (listed under "Other"); `options` may hold bare strings and a file field's `maxSize` may be text (`"5 MB"`), as the runtime accepts; a computed field built in code may use a function; and `useField`'s `inputProps` can be spread onto an `<input>` for number and boolean fields.
