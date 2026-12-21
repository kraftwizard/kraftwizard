---
'@kraftwizard/workflow-core': patch
---

A step's error names the setting at fault when there is one: `field` on the attempt's error, on `run.error` and on the `step.failed` event's `error`. Template errors name the setting whose template failed; the built-in steps name the setting they refuse (`url`, `headers`, `to`, `cc`, `bcc`, `replyTo`, `amount`, `until`, `timeout`, `fields`). A custom step can say which with `new FatalError(message, { code, field })` or `RetryableError`'s same option.
