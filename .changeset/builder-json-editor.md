---
'@kraftwizard/forms-builder': minor
---

A live JSON editor. Edit JSON in the toolbar opens the form as text, with line numbers; as you type it says where the text stops being JSON, or lists what `validateSchema` finds, by path. Apply puts the form on the canvas as one step to undo, and is refused while the JSON is invalid or the schema has errors (warnings don't stop it). It loads the first time it opens, and needs no new dependency. `ToolbarProps` takes `onEditJson`.
