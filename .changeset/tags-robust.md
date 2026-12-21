---
'@kraftwizard/forms-components': patch
---

The tags field takes numeric tags and `{ value, label }` suggestions (either crashed the form), ignores Enter while an input method is composing (it committed half a word), turns a pasted "a, b, c" into three tags, and shows focus on its box.
