---
'@kraftwizard/forms-core': minor
---

Load a record into a form that is already showing. `initialValues` that change after mount are loaded while the user has not edited the form, a new `formRef` prop gives a handle (`getValues`, `setValues`, `reset(values?)`, `validate`, `submit`), and `reset(values)` makes `values` the new reset target. After a schema edit, Reset returns to the host's initial values rather than to what had been typed.
