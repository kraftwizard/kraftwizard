---
'@kraftwizard/forms-core': minor
---

A schema carries its own text in other languages. A field's `translations`, by locale tag, gives its text props by name (`label`, `placeholder`, `helperText`, a wizard's `nextLabel`), its options' labels by value and its rules' own messages by rule type or validator; `settings.translations` gives the form's title and description. The form reads the entry for its locale (exact tag, else language, else the text as written), in a server's render too, and `translateSchema(schema, locale)` gives the translated schema. Additive: a schema without `translations` is unchanged, and `schema.json` and `validateSchema` accept it.
