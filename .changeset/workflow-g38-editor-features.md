---
'@kraftwizard/workflow-builder': minor
---

Faster editing: a command palette, snippets, an unknown-step node, drag-to-map and code colouring.

- **Command palette.** ⌘/Ctrl K, or `/`, opens it, and so does a search button on the rail. One search finds steps on the canvas by name, type or ID and jumps to them, runs editor commands (test run, undo and redo, tidy, fit and zoom, copy and paste, duplicate, delete, add a note, problems, import and export, save, publish, shortcuts, Insert variable), opens panels, adds a step by type and inserts snippets. It offers only what `features`, `allowedSteps`, read-only and `permissions` allow, and is a combobox over a grouped listbox, driven from the keyboard. `/` used to focus the step library's search; the palette's step types replace it.
- **Snippets.** New props `snippets` and `onSaveSnippet`, and the type `WorkflowSnippet` (`{ id, name, nodes, edges, schemaVersion, createdAt? }`). Save as snippet, in the inspector for several steps and in the palette, hands the selection and the connections between its steps to `onSaveSnippet`; the host stores them and passes them back in `snippets`, which the palette inserts with new IDs as a paste does. The editor stores none.
- **Unknown step types.** A step whose type isn't in the registry draws as "Unknown step: <type>" with the ports its connections use, so they still draw; the inspector says why it can't be edited and that it blocks test runs and publishing.
- **Drag to map.** A value in the variable picker can be dragged onto a setting to insert its `{{ }}`. The picker opens beside the inspector, so the settings stay in view, and loads with its first use.
- **Code colouring.** `code` settings, Run code's function included, are coloured as JavaScript or JSON, with `{{ }}` templates marked, by a small tokenizer loaded with the first code field.
