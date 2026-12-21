---
'@kraftwizard/forms-builder': patch
---

Rules, actions and expressions follow a field when it is renamed or duplicated.

Renaming rewrote only the field's own `name`: a condition on `country`, an
action aimed at it and an expression reading it kept the old name, so renaming
`country` to `countryCode` silently switched off "show State when country is
US". Duplicating or pasting copied every rule verbatim, so a copied Address
section followed the original section's inputs.

- A rename rewrites every reference to the field's old name — condition
  subjects (in `and` / `or` too) and targets, action `targetField`s, computed
  expressions and dependencies — in the field's own key space, leaving an item
  template that has a field of that name of its own alone. In an expression it
  rewrites the field where it is read, not properties, calls or strings (other
  than the argument of `$()`), and reads a name that is not an identifier
  through `$()`.
- A duplicated or pasted field or section points its references to fields
  inside it at their copies.
- The Rules tab says when a rule reads a field that is not in the form, and
  shows a rule that names its field by id.
