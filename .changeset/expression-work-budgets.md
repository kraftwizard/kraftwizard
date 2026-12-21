---
'@kraftwizard/expressions': minor
---

Bound what an expression can cost, not only how big it is.

The 10,000-step budget counts syntax nodes, so one `replace` that moves
megabytes was one step: three nested `replace` calls turned a 100-character
value into about 100 million characters inside a single render, and nothing
limited how long an evaluation ran.

- Strings an expression produces are limited to 1,000,000 characters and
  arrays to 100,000 items. `replace`, `concat`, `join` and `split` work out
  their result's size before building it; every other result, including one
  from a function added to the scope, is checked as it is produced.
- Each evaluation is limited to 100 ms (`maxTimeMs` in `evaluateAst`'s
  options), checked between steps.
- `**` and `pow` refuse exponents beyond ±1,000.

Past any limit evaluation throws an `ExpressionError`. New exports from the
interpreter: `MAX_STRING_LENGTH`, `MAX_ARRAY_LENGTH`, `MAX_EXPONENT`.
