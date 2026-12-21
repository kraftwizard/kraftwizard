---
'@kraftwizard/workflow-core': patch
---

A step whose settings template can't be evaluated now fails at once with `expression.invalid` instead of being retried with backoff.
