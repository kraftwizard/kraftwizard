---
'@kraftwizard/forms-components': minor
'@kraftwizard/forms-core': patch
---

A repeater's `minItems` and a table's `minRows` items now come with the form's starting values, so a fresh form is not made dirty or reported as changed by them, and they come back after a reset. A record loaded with fewer items than the minimum no longer passes submit. Items and rows keep their elements — and the focus in them — when moved or removed. A type's `defaultValue` function now also receives the field.
