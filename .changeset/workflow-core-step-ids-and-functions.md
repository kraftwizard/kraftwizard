---
'@kraftwizard/workflow-core': patch
---

A step named after an expression function added since the first release (`get`, `addDays`, `dateIn` and the rest) stays valid. `validate()` warns `id.shadowsFunction`: in that workflow's expressions the name means the step, as it always did at run time, and a call to the function is `template.function`. The first release's function names are still refused as step IDs.
