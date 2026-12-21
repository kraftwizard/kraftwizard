---
'@kraftwizard/forms-core': minor
---

`fromFormData(schema, formData)`, from `@kraftwizard/forms-core/server/validate`, gives back the values a form held from the `FormData` it was posted as: by `toFormData` from `@kraftwizard/forms-components`, or by an HTML form. `FormData` holds only text and files, so a number came back as `"3"`, a tick box as `"true"` and a list as JSON text, and `validateValues` refused each as the wrong shape. Each field's entry is now read as its type's value: a number or a boolean from its text, a choice as its option's own value, a list, a record or a repeater's items from JSON (a list also as one entry per item), and a file field's files as `{ name, size, type, file }`, in a repeater's items too. Text that isn't its type's value stays text, for `validateValues` to refuse.
