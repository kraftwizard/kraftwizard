---
'@kraftwizard/forms-core': minor
---

`settings.expressionPipes: true` lets a form's computed expressions use pipes (`email | domain`). Off by default, where `|` stays bitwise OR. The evaluator is called with `pipes: true` only when a form opts in, and `computedValue` takes `{ pipes }` as a fifth argument for servers.
