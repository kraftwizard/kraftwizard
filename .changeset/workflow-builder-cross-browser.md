---
'@kraftwizard/workflow-builder': patch
---

Fixes from running the editor in Firefox, WebKit and on phones:

- **Dialogs keep focus in Safari.** Safari's Tab skips buttons by default, so from a field in the middle of a dialog it could take focus out of it; focus now comes back, round to the dialog's other end.
- **Insert variable from the keyboard everywhere.** ArrowDown from the search reaches the variables, the arrow keys move between them, and ArrowUp from the first goes back to the search, since Safari's Tab doesn't reach them.
- **Toolbar names on a narrow editor.** The labels hidden to make room left the buttons' accessible names, which fell back to their tooltips ("Test run ⌘Enter"); they're now hidden from sight only.
- **Errors in the dark theme.** A setting's error in the inspector used the forms renderer's light red, 3.37:1 on the dark panel; it now uses the editor's own red for the theme.
- **The inspector's docs link** is underlined, so it doesn't rely on colour alone.
