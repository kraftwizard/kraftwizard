---
'@kraftwizard/forms-core': patch
---

A wizard's step and the open tab are UI state: moving between them no longer marks the form dirty or calls `onChange`, and `initialValues` can say which step or tab a form opens on. They stay out of the submitted values, as before.
