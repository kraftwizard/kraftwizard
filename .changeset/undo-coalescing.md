---
'@kraftwizard/forms-builder': patch
---

Undo history: form-level edits coalesce like field edits — typing a title or dragging a theme colour is one undo step instead of one per keystroke or picker tick, which pushed every structural edit out of the 50-step history (`updateSchema` takes an optional coalescing key). Undo and redo let go of a selected field that the restored form no longer has, and discarding the draft cancels an autosave still pending, which wrote the discarded form back.
