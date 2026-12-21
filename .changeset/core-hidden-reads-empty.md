---
'@kraftwizard/forms-core': minor
---

A hidden field reads as empty to conditions and computed fields, and so does a field hidden because of it, in the renderer, the store and `validateValues` alike. A tick box that hid while holding its default `true` kept the field it controlled required, where nobody could see it; and a server, sent no value for the hidden box, filled in its default and rejected what the browser had accepted. The store's new `conditionValues()` returns the values as conditions read them. If a form relied on a hidden field still driving others, show that field, or move the condition onto a field that stays visible.
