---
'@kraftwizard/forms-core': minor
'@kraftwizard/forms-components': minor
---

A form tells its host how a respondent moves through it, for funnels and drop-off (all optional, none firing for what code does):

- `handlers.onStepChange(from, to)` when they move between a wizard's steps — Next, Previous, a step's tab, or back to the step holding an error after a failed submit. Steps are `{ wizard, index, id, label }` (`FormStepInfo`).
- `handlers.onFieldFocus(key)` and `handlers.onFieldBlur(key)` when focus enters and leaves a field, by its value key (`lines.0.sku` in a repeater row). Moving within a field or into its popup isn't reported again. Built-in fields mark their root with `data-kwf-field`; a custom type can do the same.
- `handlers.onPartial({ values, currentStep, furthestStep })` for unfinished responses, on a form with `settings.partialSubmissions: true`: debounced (`partialDebounceMs`, 2 s by default), flushed when the page is hidden or the form goes away, and stopped once the form is submitted. The values are what a submit would send, without any field marked `sensitive: true` (new on fields) or of a sensitive type (password and signature; `sensitive` on a type descriptor). The store's `getPartialValues()` gives the same values.
