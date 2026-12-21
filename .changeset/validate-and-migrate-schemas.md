---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-builder': patch
---

Check schemas before trusting them, and give old ones a way forward.

Schemas were trusted structurally. Two fields sharing a name merged into one
value and the first one's `required` was dropped; a misspelt rule type
(`"requird"`) or a validator nobody registered validated nothing; a field
named `constructor` corrupted the form's state; a reference to a field that
does not exist never matched; and a schema with no `fields` array crashed the
renderer. Each surfaced as misbehaviour somewhere else, if at all.
`schema.version` is the author's own, so there was also no supported way to
evolve the schema contract between library versions.

New in `@kraftwizard/forms-core`:

- `validateSchema(schema)` returns `{ valid, issues }`, each issue with a path
  (`fields[3].name`), a code, a severity and a message. Development builds log
  them for every schema a form renders.
- `migrateSchema(schema, fromVersion?)` brings a schema up to the current
  contract and records it in the new `formatVersion`. This first step renames
  the type names an older README taught (`multiSelect`, `richText`,
  `dateTime`), which rendered "Unknown field type", and the long-form condition
  operators. The provider, the store, the designer and embedded forms apply it.
