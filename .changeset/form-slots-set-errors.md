---
'@kraftwizard/forms-core': minor
---

Content beside the fields without replacing the form: `beforeFields` and `afterFields` on `<KraftForm>` and `<FormRenderer>` render inside the form and its provider, so hooks such as `useKraftForm()` work there. `children` still replace the rendered form. The `formRef` handle gains `setErrors(errors)` for errors from your server, and an error set through it, `useKraftForm().setErrors` or an action now shows at once — it stayed hidden until the field was touched or a submit was tried.
