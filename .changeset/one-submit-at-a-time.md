---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Submit once per submit, and report a failed submit once.

`submit()` never checked whether a submit was already running, so pressing
Enter twice or double-clicking while `onSubmit` was still waiting on the
network called it twice — a duplicate order, payment or sign-up. A submit
while one is in flight now joins it instead: `onSubmit` runs once and both
callers share its outcome.

A rejecting `onSubmit` was reported to `onError` as `{ _form }` and then
rethrown into callers that never caught it — the renderer's submit handler,
the wizard's Finish button and the `submit` action — so every failed request
also surfaced as an unhandled promise rejection (Sentry noise, the Next.js
error overlay). Those callers now catch it. `submit()` itself still rejects,
so code that calls it can tell, and the message is kept in the new
`submitError` state until the next submit.
