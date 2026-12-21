---
'@kraftwizard/forms-builder': patch
---

The designer's parts subscribe to what they show: the toolbar, palette items, tree rows, inspector sub-editors, theme editor, preview and template gallery no longer re-render on every keystroke anywhere in the designer (they subscribed to the whole store); the toolbar and palette read the form when a button is pressed.
