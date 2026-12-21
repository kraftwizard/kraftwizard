---
'@kraftwizard/forms-builder': minor
---

The designer's accessibility. Its inputs', selects' and text areas' edges were about 1.25:1 against the panel, under WCAG 1.4.11's 3:1; a new `--kwfb-border-control` token draws them at 3.3:1 or more on every surface, in both themes. Under forced colours (Windows High Contrast), which drop the box-shadows every focus ring is drawn with, focus is a system-coloured outline. Adding, deleting, pasting and duplicating a field, undo and redo are announced to screen readers ("Deleted Email."), and the store's new `lastChange` says what happened. In the narrow layouts an opened drawer takes focus, Escape closes it, and focus goes back to the button or field that opened it.
