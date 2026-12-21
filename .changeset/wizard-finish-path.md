---
'@kraftwizard/forms-components': patch
---

A wizard's Finish submits its form (`requestSubmit`), so it takes the same path as a submit button: the renderer's `onSubmit`, the error count read out and focus on the first invalid field. Next marks a step's fields touched without validating them, then validates once, instead of running every validator twice per click.
