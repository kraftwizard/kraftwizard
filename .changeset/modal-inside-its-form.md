---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Keep a modal's dialog inside its form.

Popups rendered into a node beside the `<form>`, so a submit or reset button in
a modal had no form: a "Save" button in a dialog did nothing, Enter in its
inputs submitted nothing, and the search for the first invalid field after a
failed submit never looked inside it. The renderer now gives popups a node
inside its form. With every way of closing a modal switched off — no close
button, no Escape, no outside click — it was a keyboard trap; its close button
now stays in that case, and it is named "Close" (it was announced as
"Cancel").
