---
'@kraftwizard/expressions': patch
---

Turning a value into text keeps to the size and time budgets. `+`, comparisons, `==`, arithmetic on a list, a computed key, `upper` and the other text functions, `join` and `json()` converted a list (or a list of lists) to text in full, then checked its length: one step could build hundreds of megabytes and take seconds. Each conversion now counts the length as it writes and throws an `ExpressionError` at `MAX_STRING_LENGTH`, before building the rest; `json()` and a template's `{{ }}` output use a length-counting `JSON.stringify`. Results below the limit are unchanged.
