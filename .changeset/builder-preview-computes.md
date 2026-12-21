---
'@kraftwizard/forms-builder': patch
---

Preview computes computed fields. Core carries no expression evaluator and the designer installed none, so a calculated field sat empty in Preview. It now loads `@kraftwizard/expressions`, a new dependency, when Preview opens, and keeps an evaluator the host installed.
