---
'@kraftwizard/expressions': minor
---

Maths for worksheets: `sumOf(rows, key)` adds one column of rows (`sum(rows)` reads each row as 0), `log`, `log10`, `exp`, `median` and `stdev` (a sample deviation, of a list or of the arguments, blanks left out), and `fixed(x, places)`, a number as text with fixed decimals. They are added names, so a workflow step already using one as its ID keeps it.

`schemaExpressionIssues(schema)`, from the new `@kraftwizard/expressions/checks`, checks a schema's expressions before anyone fills the form in, for `validateSchema`'s `expressions` option: what doesn't parse, `^` written for a power (it is XOR here), a function that doesn't exist, `sum(a, b)`, and names no field holds.
