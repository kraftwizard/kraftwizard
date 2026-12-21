---
'@kraftwizard/forms-builder': patch
---

Generate code that compiles for any schema, and that a schema cannot inject into.

A field's pattern went into the generated Zod file as a regex literal and the
form's id into the generated component's fetch URL, both as they stood. The
date pattern `^\d{2}/\d{2}$` broke the file with five syntax errors, an empty
pattern turned the rest of the line into a comment, and a quote in either let
an imported or tenant-authored schema write code into the customer's component
or server-side schema. Patterns are now written as `new RegExp("…")` from a JSON
string and the URL as a JSON string of the encoded id; an empty or invalid
pattern, or a limit that is not a number, is left out, as the form ignores it.
Every target generated from every bundled template is now compiled in tests.
