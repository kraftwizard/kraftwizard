---
'@kraftwizard/workflow-core': patch
---

`validate()` and `migrate()` no longer throw on a definition without a `nodes` or `edges` list; `validate()` reports it as `format.shape`. Found by the new fuzz and property tests.
