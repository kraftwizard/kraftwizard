---
"@kraftwizard/expressions": minor
---

`renderTemplate` and `templateValue` take `maxRenderMs`, one time budget for the whole render shared by all its `{{ }}` (each still has its own `maxTimeMs`). Without it, a template of many quick expressions could run for as long as their budgets added up to. The workflow runtime gives each step's templates one second.
