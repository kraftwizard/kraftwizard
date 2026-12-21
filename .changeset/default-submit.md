---
'@kraftwizard/forms-core': minor
'@kraftwizard/forms-components': minor
---

`<KraftForm>` draws a Submit button after the fields when the schema has inputs and nothing that submits it — no submit button, no wizard. It is labelled in the form's locale; `submitLabel="Send"` relabels it and `submitLabel={false}` turns it off (hosts that add their own button should pass `false`). `<FormRenderer submitLabel>` does the same, off by default. A field type declares that it submits the form with `submitsForm(props)` in its descriptor; the `button` (as a submit button) and `wizard` types do.
