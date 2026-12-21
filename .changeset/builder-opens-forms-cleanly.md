---
'@kraftwizard/forms-builder': patch
---

Open a form in the designer without corrupting the host's stored forms.

The designer applied `initialSchema` by merging it into a store that outlives
any one builder, after its `onChange` effect had already fired with whatever
that store held. A host wired as `onChange={(s) => api.save(formId, s)}` saved
the previous form over the one being opened, every time it was opened; the
opened form inherited the previous one's description, theme and language; and
one undo brought the previous form back, ready to be saved.

Opening a form now replaces the schema outright, brings it up to the current
schema contract (as importing already did, so an old saved `"false"` default
no longer ticks a consent box), and starts a fresh undo history and
selection. `onChange` fires for the user's own changes only — edits, undo and
redo, imports and templates — and never for the form the host passed in, and
an inline handler no longer re-reports the same schema on every render.

Passing a form with a different `id` to a mounted designer opens that form; a
re-render with the same form keeps the user's edits. The new `schemaKey` prop
names the form when its `id` does not. Loading a template replaces the form
rather than merging into it, and stays one undoable step.

The store gains `loadSchema` (open a form), `replaceSchema` (replace the form
as one undoable edit) and `revision`, which counts the user's changes.
