---
"@kraftwizard/workflow-core": patch
---

An operator's retry is audited with the step it continues from (`fromStep`), which was always `null`. A step whose templates run out of time says the budget it was given (`took longer than 1000 ms`), not what was left of it.
