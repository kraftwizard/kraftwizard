---
'@kraftwizard/workflow-builder': minor
---

`@kraftwizard/forms-core` is now a peer dependency of the workflow builder, as it is of the forms components it renders steps with, so an app that also renders KraftWizard forms has one copy of the form engine. Install it beside the builder: `npm install @kraftwizard/workflow-builder @kraftwizard/workflow-core @kraftwizard/forms-core`.
