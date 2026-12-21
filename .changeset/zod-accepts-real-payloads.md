---
'@kraftwizard/forms-builder': patch
---

Generate a Zod schema that accepts what the form actually submits.

The generated server-side schema answered 400 to valid submissions. Its type
switch matched `multiSelect` and `dateTime`, which nothing registers; a slider,
range, date range, file, matrix, table and repeater became a string or a number;
a repeater's template fields became top-level keys; an optional field was only
`.optional()`, though the store submits '' for a blank text field and null for
a blank number; and a required consent box was `z.boolean()`, which accepts
false.

Each type now has the shape the store submits — option values keep their type,
a range is `{ min, max }`, a date range `{ start, end }`, a file list carries
name, size and type, a repeater is a list of item objects — an optional field
also accepts its blank, a required checkbox must be `true`, and a type's own
checks (an email field's address check) are included once.
