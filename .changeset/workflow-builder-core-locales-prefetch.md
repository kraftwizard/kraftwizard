---
'@kraftwizard/workflow-builder': patch
---

In Spanish and French, the step settings show the forms renderer's own strings in the editor's language from their first paint: its validation messages and the components' labels. The renderer now loads its Spanish and French only when a form first asks for them, so the editor fetches them with its settings help as it mounts, before a step is opened. Nothing is added to the editor's first load.
