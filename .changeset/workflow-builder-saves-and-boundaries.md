---
'@kraftwizard/workflow-builder': patch
---

Saving marks saved exactly the definition that was sent: an edit made while `onSave` or `onPublish` runs stays unsaved, and a save or publish result that comes back after `setDefinition` loaded another definition is dropped (`save()` and `publish()` resolve `false`), so it no longer gives that definition the old save's revision.

A step on the canvas, the inspector, a panel or a dialog that throws while it draws now shows “This part of the editor hit an error” and Retry in its place, instead of unmounting the editor and the host's page. A panel or dialog whose chunk fails to load is tried once more, then shows the same fallback, whose Retry loads it again. Each failure goes to `onError` as `{ area: 'node' | 'inspector' | 'panel' | 'chunk', error, id }`, `id` being the step, panel or dialog. The fallback's strings are the new `err.part` and `err.retry` keys, in English, Spanish and every language pack; the unused `err.panel` and `err.reload` keys are gone. `createStepRegistry` (and `StepRegistry.register`) gives a setting without `props` empty ones, and throws a clear error for a manifest without a `type` or whose `settings` isn't a list.
