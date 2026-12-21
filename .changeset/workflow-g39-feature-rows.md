---
'@kraftwizard/workflow-core': patch
'@kraftwizard/workflow-builder': patch
---

Email triggers, and fixes to existing features.

- **Email received:** `createEmailHandler({ runtime, storage })` starts the active `trigger.email` workflow for a message the host's inbound-mail service parsed and routed: the mail must go to the trigger's address and match its subject words; a repeated `messageId` starts nothing new, and each mail counts against the inbound limit as a `start`.
- **Preview submissions:** `start(…, { preview: true })` runs no step when the form trigger ignores preview submissions (`skipTests`, on by default): the run is recorded as a test run that ended `filtered`, so it never counts as usage.
- **Event subscribers:** an async `runtime.on()` listener that rejects is logged, never an unhandled rejection that can stop the process.
- **Form-aware variables:** the editor's `formSchema(formId)` prop gives a form trigger's variables, autocomplete and generated test input the form's own fields and types.
- **Single-step test:** "Test this step" runs only that step, with the steps before it pinned to their pinned, last-run or sample outputs (Set variable steps still run); a step inside or after a loop runs what comes before it, as before.
