---
'@kraftwizard/forms-builder': minor
---

The form's settings edit its document details: number, revision, issue date, header and footer, written to `schema.document`. An emptied value removes its key, and the last one removes `document`. `updateSchema` now removes a key given as `undefined` rather than keeping it with no value. The section loads when the form's settings show.
