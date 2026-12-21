---
'@kraftwizard/forms-core': minor
---

Ship a JSON Schema for form files: `@kraftwizard/forms-core/schema.json`.

`validateSchema()` checks a form at runtime, but nothing checked a form file
as it was written, so a misspelt operator, an unknown action, a rule without
a type or an event no field fires showed up only when the form misbehaved.
Point `"$schema"` at the shipped file and an editor or CI step reports them.
`FormSchema` accepts a `$schema` key, which is ignored at runtime.
