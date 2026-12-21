---
'@kraftwizard/forms-builder': minor
---

Hosts put their own editors and panels in the designer. `propertyEditors` replaces the inspector's control for a setting, by key (`placeholder`) or by type and key (`rating.max`, which wins); the component gets `{ field, name, value, onChange, id, label }`, its change is one undoable step, and by type and key a setting the type doesn't declare is added under More settings. `slots.toolbar` goes at the end of the toolbar, and `slots.inspector(field)` at the foot of the inspector, given `null` for the form's own settings. New types `PropertyEditorProps`, `PropertyEditors` and `BuilderSlots`.
