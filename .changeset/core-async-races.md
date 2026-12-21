---
'@kraftwizard/forms-core': patch
---

Slow validators no longer race the rest of the form:

- Submit sends the values it checked. A value typed while an async validator was still checking was submitted unchecked; such a change is now checked too before anything is sent.
- `reset()` during a check keeps the check's late result off the fresh form, where it showed a stale error.
- A repeater row's field lets only its latest check write a result, as other fields already did.
- A store rebuilt while `onSubmit` is still running (`from`, when the schema changes) takes that submit over, so pressing submit again joins it instead of submitting twice.
