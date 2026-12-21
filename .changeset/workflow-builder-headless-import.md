---
'@kraftwizard/workflow-builder': minor
---

`prepareImport` is exported from `@kraftwizard/workflow-builder/ai`, with its `Prepared` type. It reads pasted or generated JSON as a definition to load, as the editor's import does: migrated to the current format, without the step types an account may not use, keeping the current workflow's ID, version and host metadata. It moved out of the import dialog into a module with no React, so a server can run it on a model's answer. The import dialog, pasting steps from another tab and the copilot behave as before.
