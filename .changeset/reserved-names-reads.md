---
'@kraftwizard/forms-core': patch
---

A field named like an object property (`__proto__`, `constructor`, `toString`) no longer receives an inherited value as its error or touched state: the renderer and `useField` read `errors['__proto__']` as `Object.prototype`, which then failed to render.
