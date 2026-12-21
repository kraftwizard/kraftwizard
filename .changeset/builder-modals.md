---
'@kraftwizard/forms-builder': patch
---

The Code and Preview overlays are proper modals: focus moves in when they open, Tab stays inside, Escape closes them and focus returns to the button that opened them; Preview is now a labelled `dialog`. Escape lets a popup inside the preview (a select's list) close first. The designer's dialogs no longer refocus their first control on every keystroke when given an inline `onClose`.
