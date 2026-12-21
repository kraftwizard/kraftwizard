---
'@kraftwizard/forms-builder': patch
---

Keep a cleared property cleared.

Clearing a text property saved `undefined`, which the store deletes, so a
property the field type has a default for — a text field's placeholder "Enter
text", a label, a currency code — came back: on the canvas straight away, and in
the saved JSON, after a reload, in the preview and in a PDF, while the
properties box stayed empty. Such a property now keeps an empty string; one the
type has no default for is still removed. The Label, Placeholder, Help text and
Tooltip boxes also show the field's effective value, as the canvas does.
