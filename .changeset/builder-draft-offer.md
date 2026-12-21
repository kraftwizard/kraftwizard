---
'@kraftwizard/forms-builder': minor
---

The autosaved draft comes back over a form the host opens. With `initialSchema` and a `storageKey` the draft was never read, so a reload lost every unsaved edit; now, when the draft holds edits to that same version of the form that were never saved, the designer offers them back — Restore changes applies them as one undoable step, Discard them removes the draft — and a draft of another form, or of a version saved since, is not offered. A restored draft, offered or opened on mount, is reported through `onChange` and counts as unsaved; it used to reach neither. New on the store: `draftOffer`, `offerDraft()`, `acceptDraft()` and `declineDraft()`, and `markSaved(revision, schema?)` takes the form as saved. The draft keeps a note beside it under `<storageKey>.meta`, which `clearBuilderDraft` removes too.
