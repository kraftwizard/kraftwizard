---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': patch
---

Custom steps can wait for an outside system to call back: `ctx.suspend({ timeoutSeconds })` returns a single-use token for the outside system and a `callback` wait; the run holds no worker until `runtime.resumeWait(token, payload)` calls the handler again with `resumed: { by: 'callback', payload }`, or the timeout calls it with `by: 'deadline'`. Only the token's hash is stored. The run inspector shows callback waits.
