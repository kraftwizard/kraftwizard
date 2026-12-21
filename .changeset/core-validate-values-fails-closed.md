---
'@kraftwizard/forms-core': minor
'@kraftwizard/forms-components': patch
---

`validateValues` fails closed. It used to accept what the form would never have sent; now:

- It always checks: `settings.validateOnSubmit: false` lets the browser submit unchecked, not the server accept anything.
- Computed fields are computed again, not taken from the request. A form with any needs `setExpressionEvaluator` first (now also exported from `/server/validate`), or `validateValues` throws.
- Keys no field holds are dropped from `values`, in repeater rows and embedded forms too; `keepUnknownKeys: true` keeps them.
- The built-in field types' own rules (a required tick box, an email field, a number's bounds) apply without registering the components, which a Next.js route handler cannot do. Core's new `builtInTypeFacts` table carries them, and `@kraftwizard/forms-components` now takes its implied rules from it.
- Each value must have its type's shape (a list or an object no longer gets past `maxLength`, `pattern` or `email`), and a choice must be one of the field's options as they are at the time, unless the field sets `allowCustom`.
- A schema that is not a valid form, one nested to exhaust the stack, or values that are not an object, come back as `{ valid: false }` with the reason under `_form` (and the schema's problems in `issues`), rather than throwing.
