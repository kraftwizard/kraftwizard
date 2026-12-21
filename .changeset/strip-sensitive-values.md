---
'@kraftwizard/forms-core': minor
'@kraftwizard/forms-components': patch
---

`stripSensitiveValues(schema, values)` in `@kraftwizard/forms-core/server` (and the main entry): the sensitive-field rule the renderer applies to unfinished responses, for a server to apply again to what it receives. A field is sensitive when marked `sensitive: true`, of a sensitive type (password, signature), or inside a container or embedded form marked so — in a repeater's rows too. It is the one implementation `onPartial` uses as well. `isSensitiveField`, `valueTypeOf` and `builtInValueTypes` (what the built-in types mean for values, without their components) come with it; `@kraftwizard/forms-components` registers its types with those same facts.
