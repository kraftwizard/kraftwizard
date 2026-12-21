---
'@kraftwizard/forms-core': patch
---

Rebuild the form's state when the schema's content changes, not only its version.

The store was keyed on `id@version`, so a host that changed a form's fields
without bumping the version — a feature flag, a tenant's extra field, a CMS
edit — kept validating against the old ones: a removed required field blocked
submit with nothing on screen, and a new field had no default and no
validation. The store is now also keyed on a digest of the fields and
settings; an equal schema passed on a re-render still keeps it.

On a rebuild of the same form, what the user typed is kept, even over
`initialValues` (which are for the form's first render). A different form
(another `id`) now starts from its own `initialValues` instead of inheriting
the previous form's input.
