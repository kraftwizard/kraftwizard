---
'@kraftwizard/forms-builder': patch
---

List-type property editors (tag suggestions, colour presets, rich-text toolbar, list default values) keep what is typed and read it into items when the box is left (or on Enter in a one-line box). They split, trimmed and filtered on every keystroke, so "New York" lost its space as it was typed and a new line could not be started.
