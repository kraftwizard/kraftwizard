---
'@kraftwizard/forms-core': minor
---

Make expressions inside a form mean what `@kraftwizard/expressions` says.

Core passed its own table of 37 functions to the evaluator, spread over the
expression package's functions and over the form's values. Seventeen names
collided with different meanings, so `sum(prices)` over [10, 20, 30] was 60 in
the expressions package and its tests but 0 in a real form, `avg` was 0 and
`replace` read its search text as a regular expression. A field named
`currency`, `number`, `count`, `first` or `today` could not be read by name at
all: the function shadowed it.

Core now adds only `$` (read a field whose name is not an identifier), so a
computed field evaluates exactly as `@kraftwizard/expressions` documents, and a
field's name always reaches its value.

Breaking: `builtInFunctions` is no longer exported from `@kraftwizard/forms-core`, and
names only core defined no longer exist in expressions. Use the expression
package's equivalents: `ifElse` for `if`, `len` for `length`, `substring` for
`substr`, `contains` for `includes`, `daysBetween` for `dateDiff`, and
`formatCurrency` / `formatNumber` for `currency` / `number`.
