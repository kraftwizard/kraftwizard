---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Validate embedded forms, and bound how they load.

An embedded form's fields rendered into the host form's top-level keys, which
the store had compiled from the host schema alone: a required "Tax ID" inside
one showed its asterisk, had no default value and submitted as nothing. Two
copies of one section (billing and shipping) shared values and DOM ids. A form
that embedded itself, directly or through other URLs, kept fetching and
nesting; and a response with no `fields` array (an API envelope, an error
body, an inline `{ id }`) made the renderer draw the host form's own fields
inside the embed, recursing until the tab froze.

An embedded form is now a section of the host form. Its values form a record
under the embed's own key, `{ billing: { street } }`, seeded from the
section's defaults and from `initialValues.billing`. Its fields are validated
like any other, and reported under their section path, `billing.street`; a
hidden embed's fields are skipped. Conditions inside the section read its own
fields first, then the host form's. Inline schemas are compiled with the
store; one fetched from `formUrl` is handed over with the new store action
`registerSection` before it renders.

Loading is bounded: a URL already being embedded further out is refused, as
is nesting deeper than five forms; a response that is not a form schema is
reported instead of rendered; and each URL is fetched once per page.

New in `@kraftwizard/forms-core`: `FormSection` renders fields as a section of the
current field, `useSectionScope` tells a custom container which section it is
in, `isFormSchema` and `isFieldList` check the shape of schema JSON, and a
descriptor's `sectionFields` declares a type that holds a section.
