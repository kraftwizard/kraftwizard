---
'@kraftwizard/forms-core': patch
---

`onFocus` and `onClick` field actions run — focus entering the field, and a click anywhere in it. The designer offered them and the schema declared them, but only `onChange` and `onBlur` were ever dispatched.
