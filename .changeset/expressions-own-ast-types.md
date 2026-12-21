---
'@kraftwizard/expressions': patch
---

The published types no longer import jsep's, which do not compile in a project with `skipLibCheck: false` (TS1203), so such a project got errors from this package. `parse` and `evaluateAst` use this package's own `ExpressionNode`, the same shape jsep produces, now exported with `ExpressionValue`.
