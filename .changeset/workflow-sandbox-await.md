---
'@kraftwizard/workflow-core': patch
---

Run code: the code is now the body of an async function, so `await` works at its top level (`const a = await Promise.resolve(2); return a` failed with a syntax error). Synchronous code is unchanged.
