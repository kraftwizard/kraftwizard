---
'@kraftwizard/forms-core': patch
---

Keep a field that throws from taking down the form and the page.

Nothing in the library caught a render error. Schemas come from databases, APIs
and other users, and one component choking on one — options given as a string,
a QR value past the code's capacity, an object where a label belongs —
unmounted the whole form, losing everything the user had typed, and with no
boundary of the host's above it, left a white page.

Every field now renders inside an error boundary. A field that throws is
replaced by "This field could not be shown." while the rest of the form keeps
working and keeps its values, its own included; the field tries again when its
definition changes, as when the designer fixes the property that broke it.
`<KraftForm>` has a boundary of its own, so a form that cannot render at all
fails inside its root. Both report through the new `onRenderError(error,
field?)` handler.
