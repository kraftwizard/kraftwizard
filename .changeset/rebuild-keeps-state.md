---
'@kraftwizard/forms-core': patch
---

A form rebuilt for a changed schema — the same form with new content, such as help text that loads late — keeps the respondent's place as well as their values: touched state, errors (an error set from outside still blocks submit until its field changes) and the submit count are kept for every field the new schema still has, and dropped for fields that are gone. A field blurred before the change used to lose its error. `createFormStore` takes the store it replaces as `from`.
