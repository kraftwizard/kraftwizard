---
'@kraftwizard/forms-builder': patch
---

Keep the designer's keyboard shortcuts inside the designer.

They listened on the whole document, and undo was handled before the
text-editing check: Cmd/Ctrl+Z in the host page's own text fields — or in the
designer's Label box — undid the designer instead, and Backspace on any focused
button, the host's or Cancel in the designer's own clear-form dialog, deleted
the selected field. Cmd/Ctrl+V pasted a field into the form from anywhere on
the page.

Shortcuts are now handled on the designer's own element, only for keys pressed
inside it, never inside a dialog or a text input, and Delete and Backspace
leave buttons and other controls alone.
