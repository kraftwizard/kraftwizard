---
'@kraftwizard/forms-core': minor
---

`validateValues(schema, values, { locale? })`, from the new entry `@kraftwizard/forms-core/server/validate`, checks submitted values the way the form does: it runs the form store the renderer runs, with the same required, length, bound, email, URL, pattern, phone, date-limit and custom rules and the same conditions. It answers `{ valid: true, values }` with what `onSubmit` would have received, hidden fields left out, or `{ valid: false, errors }` keyed as the form keys them. Like `/server` it has no `"use client"` directive and imports no React; it is a separate entry because it carries the store, so `/server` stays small for servers that only check schemas.
