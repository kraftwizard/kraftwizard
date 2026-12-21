---
'@kraftwizard/forms-core': patch
---

`$()` in a computed field reads only the form's own values. `$("constructor")` returned the `Object` function and `$("__proto__")` `Object.prototype`, so an expression from a stored schema could reach `Object.assign`, `Object.keys` and the like; they now read nothing, as any key no field holds does.
