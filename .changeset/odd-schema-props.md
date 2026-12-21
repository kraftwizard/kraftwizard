---
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-core': patch
---

A prop of the wrong type in a schema is now ignored instead of failing the field with "could not be shown": a label, content or placeholder given as an object, a table's or matrix's columns or rows that are not a list, a breadcrumb's items that are not a list, a colour value that is not text, and an image source that is a number (`safeUrl` now returns nothing for anything but a string).
