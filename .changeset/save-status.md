---
'@kraftwizard/forms-builder': patch
---

Save says what happened: `onSave` may return a promise, and the toolbar shows "Saving…", then "Saved" — or "Could not save. Try again." when it rejects or throws (it said "Saved" either way). Without `onSave`, Save writes the local draft at once and says so only if the browser stored it. The store gains `flushDraft()` and `flushPendingDraft()`, and a pending autosave is written when the page is left.
