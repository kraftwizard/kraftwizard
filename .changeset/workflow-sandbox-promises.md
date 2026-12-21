---
'@kraftwizard/workflow-core': patch
---

Run code: a returned promise was reported as success with `{}`, even when it rejected, never settled, or was stopped at the time limit. The sandbox now settles it inside the interpreter under the same deadline: its value is the result; a rejection fails the step with the error's name and message; a promise that can't settle (there are no timers) and any interrupt — in a promise executor, a job or a `try` — fail with `code.timeout`. The code can't fake the result by replacing `Promise.resolve` or `JSON.stringify`.
