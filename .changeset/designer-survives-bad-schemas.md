---
'@kraftwizard/forms-builder': patch
---

One bad schema no longer takes the designer down, or keeps it down.

The only check on an imported schema or the autosaved draft was that `fields`
was an array. A field whose props had the wrong shape — `matrix.rows: "x"`,
`select.options: "abc"` — threw when selected and unmounted the whole designer;
autosave had already written it, so every reload crashed again until
localStorage was cleared by hand.

- Importing checks the schema's structure (`validateSchema`: shapeless fields,
  duplicate ids and keys, nesting) and refuses it with the reasons, and refuses
  a file over 5 MB.
- A draft with structural errors is set aside under
  `kraftwizard.forms.builder.draft.rejected`, with a console warning, instead of being
  loaded.
- The properties panel contains a field it cannot draw, saying so and offering
  to delete the field or undo; the rest of the designer stays usable.
- Any other failure shows a way back — Undo last change, Discard draft — in
  place of the designer, and the change that caused it is not autosaved.
