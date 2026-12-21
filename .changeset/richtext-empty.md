---
'@kraftwizard/forms-components': patch
---

A rich-text field typed in and cleared is blank again: the `<br>` or `<p><br></p>` a browser leaves behind is stored as `''`, so a required editor that looks empty no longer passes.
