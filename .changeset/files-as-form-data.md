---
'@kraftwizard/forms-components': minor
---

Post files with `toFormData`, and read size limits written with their unit.

A file field's value holds the browser's `File` objects, which
`JSON.stringify` writes as `{}`: the obvious
`fetch(url, { body: JSON.stringify(values) })` silently dropped every file, and
nothing shipped to send them. `toFormData(values)` builds `FormData` with the
files themselves under their field's name (a file inside a repeater item under
its item path, `lines.0.doc`) and the other values as text or JSON.

`maxSize: "5MB"` was read as `Number("5MB")`, NaN, so no file was ever too
large; a size with its unit ("5MB", "500 KB") is now read as such
(`parseByteSize` is exported). The value shape is documented, and that `accept`
and `maxSize` are checked in the browser only.
