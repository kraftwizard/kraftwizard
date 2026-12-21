---
'@kraftwizard/expressions': minor
---

One function catalogue, and pipes as sugar for it.

- New built-in functions: `dateIn`, `timeIn`, `addDays`, `addHours` and `weekday` for date maths in a time zone (across clock changes), a `timeZone` argument for `daysBetween`, `get(value, path, fallback)` for a path lookup with a default, and `domain`, `first`, `default` and `json`, which were pipes or workflow-only before.
- A pipe is the function of the same name with the value first: `x | lower` is `lower(x)`, and every function is a pipe (`x | substring:0, 3`). `| count`, `| join`, `| currency` and `| number` keep the output they shipped with; the README lists how each differs from its function.
- A pipeline is one evaluation: the value and every pipe's arguments share one step and time budget, and each pipe counts as a step. Each part used to start a budget of its own.
- `evaluateExpression(expression, { pipes: true })` and `collectDependencies(expression, { pipes: true })` read a top-level `|` as a pipe. Without `pipes`, `|` is bitwise OR.
- `collectDependencies` reports a field named like a function (`count + 1` reads `count`); it dropped such fields.
- `builtInFunctionNames` lists the names a workflow step ID can't take; `functionNames` lists every callable name, and `addedFunctionNames` the callable names that aren't reserved, so a step may use one as its ID.
