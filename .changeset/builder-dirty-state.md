---
'@kraftwizard/forms-builder': minor
---

The designer knows what is unsaved. `onDirtyChange(isDirty)` reports when the form gains or loses unsaved changes, and the store's `isDirty` says the same, for a "leave without saving?" prompt. A save marks saved only the form as it was when the save began: "Saved" used to cover an edit made while `onSave` was still running, and now the status says newer changes are not saved yet. Cmd/Ctrl+S saves from anywhere in the designer, typing in the inspector included, instead of the browser saving the page.
