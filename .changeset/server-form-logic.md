---
'@kraftwizard/forms-core': minor
---

`@kraftwizard/forms-core/server` now carries the form's logic, with no React: `evaluateFieldConditions`, `resolveFieldState`, `computedValue`, `evaluateExpression`, `setExpressionEvaluator`, `hasExpressionEvaluator`, `testPattern`, `compilePattern`, `patternProblem`, `describePatternProblem`, `MAX_PATTERN_INPUT` and `buildRefToKeyMap`. A server can re-check a submission as the browser did, and tell that a rule hid a required field. `computedValue(field, values, resolveRef)` gives a field's computed value exactly as the form computes it — the store now computes through it — and is exported from the main entry too, with `buildRefToKeyMap`.
