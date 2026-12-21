---
'@kraftwizard/forms-core': patch
---

Schema `style` and `className` no longer reach outside the field. A field keeps sizing, spacing, colour, type and flex/grid styles, and loses positioning (`position`, `inset`, `z-index`, transforms and utilities such as `fixed inset-0 z-50`), `url(…)` values and negative margins; `color`/`backgroundColor` overrides must be colours. Pass `trustSchemaStyles` to `KraftFormProvider` (or `KraftForm`) to apply schema styles as they are.
