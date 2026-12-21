---
'@kraftwizard/forms-core': minor
---

`<KraftForm onSubmit>` now receives the form's values once they pass validation, as `handlers.onSubmit` does. It was the renderer's native submit handler: it got the DOM event and skipped validation, so `onSubmit={(values) => save(values)}` type-checked and saved an event object. To take over the native submit, pass `onSubmit` to `<FormRenderer>` instead.
