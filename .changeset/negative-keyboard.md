---
'@kraftwizard/forms-components': patch
---

Number, formatted-number and map coordinate fields that take negative numbers no longer ask for the decimal keyboard, which on iOS has no minus key; a field whose minimum is zero or more still gets it.
