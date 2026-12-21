---
'@kraftwizard/forms-builder': minor
---

`slots.panel` puts a side panel of the host's own in the designer: after the inspector, and over the canvas where the designer is narrow. A panel applies a whole form as one undoable change with `replaceSchema`, from `useBuilderStore`. The slot has no chrome of its own: content the host hides and keeps mounted takes no width, and where the designer is narrow a hidden panel leaves no shadow and catches no clicks.
