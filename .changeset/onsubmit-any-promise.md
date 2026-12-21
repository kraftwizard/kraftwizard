---
'@kraftwizard/forms-core': patch
---

`handlers.onSubmit` may return any promise. It was typed `void | Promise<void>`,
so `onSubmit: (values) => fetch(url, …)` — returning `Promise<Response>` — did
not type-check. The form waits for the promise either way and ignores what it
resolves to.
