# @kraftwizard/expressions

## 0.2.0

`@kraftwizard/expressions` is the sandboxed expression language behind computed fields and workflow templates: a parser and interpreter with one function catalogue, pipes and `{{ }}` templates. This first release bounds what an expression can cost and reads dates in local time.

**Highlights**

- One function catalogue, with pipes as sugar: `x | lower` is `lower(x)`, enabled with `{ pipes: true }`. New functions include `today()`, `get(value, path, fallback)` and time-zone date maths with `dateIn`, `timeIn`, `addDays`, `addHours` and `weekday`.
- Templates for workflow settings: `renderTemplate`, `templateValue` and `evaluatePipeline`, with `maxRenderMs` as one time budget for a whole render.
- Cost limits: results are capped at 1,000,000 characters and 100,000 items, each evaluation at 100 ms (`maxTimeMs`), and exponents at ±1,000. Past a limit, evaluation throws an `ExpressionError`.
- A tighter sandbox: names resolve only from the scope's own properties, so `Object.prototype` members cannot be reached or called.
- Maths for worksheets: `sumOf(rows, key)` adds up one column of a table's rows, with `log`, `log10`, `exp`, `median`, `stdev` (a sample deviation, blanks left out) and `fixed(x, places)`. `schemaExpressionIssues`, from `@kraftwizard/expressions/checks`, checks a form's expressions before anyone fills it in: what doesn't parse, an unknown function or name, `sum(a, b)`, and `^`, which is XOR here.
- `expressionGrammar` exports the node types, operators and limits the interpreter accepts, and the published types no longer depend on jsep's.

**Upgrading:** this is the first published release, so there is nothing to migrate. If you tried a preview build, the details below include a migration note for each change that affects it.

The full list of changes follows.

### Details

#### Minor Changes

- Dates in expressions are read in local time, as the form stores them. `year('2024-01-01')` was 2023 west of UTC, because `YYYY-MM-DD` was read as UTC midnight; `daysBetween` mixed UTC dates with local date-times. New `today()` gives the local date as `YYYY-MM-DD`. The date tests now also run in Kolkata and New York (`npm run test:tz`).
- Bound what an expression can cost, not only how big it is.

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

- One function catalogue, and pipes as sugar for it.

  - New built-in functions: `dateIn`, `timeIn`, `addDays`, `addHours` and `weekday` for date maths in a time zone (across clock changes), a `timeZone` argument for `daysBetween`, `get(value, path, fallback)` for a path lookup with a default, and `domain`, `first`, `default` and `json`, which were pipes or workflow-only before.
  - A pipe is the function of the same name with the value first: `x | lower` is `lower(x)`, and every function is a pipe (`x | substring:0, 3`). `| count`, `| join`, `| currency` and `| number` keep the output they shipped with; the README lists how each differs from its function.
  - A pipeline is one evaluation: the value and every pipe's arguments share one step and time budget, and each pipe counts as a step. Each part used to start a budget of its own.
  - `evaluateExpression(expression, { pipes: true })` and `collectDependencies(expression, { pipes: true })` read a top-level `|` as a pipe. Without `pipes`, `|` is bitwise OR.
  - `collectDependencies` reports a field named like a function (`count + 1` reads `count`); it dropped such fields.
  - `builtInFunctionNames` lists the names a workflow step ID can't take; `functionNames` lists every callable name, and `addedFunctionNames` the callable names that aren't reserved, so a step may use one as its ID.

- `renderTemplate` and `templateValue` take `maxRenderMs`, one time budget for the whole render shared by all its `{{ }}` (each still has its own `maxTimeMs`). Without it, a template of many quick expressions could run for as long as their budgets added up to. The workflow runtime gives each step's templates one second.
- Maths for worksheets: `sumOf(rows, key)` adds one column of rows (`sum(rows)` reads each row as 0), `log`, `log10`, `exp`, `median` and `stdev` (a sample deviation, of a list or of the arguments, blanks left out), and `fixed(x, places)`, a number as text with fixed decimals. They are added names, so a workflow step already using one as its ID keeps it.

  `schemaExpressionIssues(schema)`, from the new `@kraftwizard/expressions/checks`, checks a schema's expressions before anyone fills the form in, for `validateSchema`'s `expressions` option: what doesn't parse, `^` written for a power (it is XOR here), a function that doesn't exist, `sum(a, b)`, and names no field holds.

#### Patch Changes

- Turning a value into text keeps to the size and time budgets. `+`, comparisons, `==`, arithmetic on a list, a computed key, `upper` and the other text functions, `join` and `json()` converted a list (or a list of lists) to text in full, then checked its length: one step could build hundreds of megabytes and take seconds. Each conversion now counts the length as it writes and throws an `ExpressionError` at `MAX_STRING_LENGTH`, before building the rest; `json()` and a template's `{{ }}` output use a length-counting `JSON.stringify`. Results below the limit are unchanged.
- Exports `expressionGrammar`: the node types, operators, forbidden names and limits the interpreter accepts, from the same sets it checks against, so a published grammar can't drift from the code. The interpreter now refuses any operator outside those sets before evaluating it.
- `min()` and `max()` read a list's items: `max(prices)` read the list as one number and gave 0. A list among other arguments counts its items too, a list of any length works (the values are folded, not spread into the call), and nothing to compare gives 0, as `sum` does.
- The published types no longer import jsep's, which do not compile in a project with `skipLibCheck: false` (TS1203), so such a project got errors from this package. `parse` and `evaluateAst` use this package's own `ExpressionNode`, the same shape jsep produces, now exported with `ExpressionValue`.
- Resolve names only from the scope's own properties.

  Identifiers and calls looked names up with `in` on a plain object, so all of
  `Object.prototype` answered: `valueOf` and `hasOwnProperty` evaluated to native
  functions, and `constructor(1)` called the global `Object` function, although
  calls are meant to reach only the functions in the scope. Nothing escaped the
  sandbox (those calls threw or only wrapped a value), but the allowlist had a
  hole. Now an inherited name evaluates to `undefined`, calling one throws
  `Unknown function`, and `constructor(...)` is refused like the bare identifier.
  `evaluateExpression` builds its scope with a null prototype, and the same
  own-property rule applies to a scope passed straight to `evaluateAst`.

  Member access no longer hands out inherited methods: `items.map` and
  `name.toUpperCase` are `undefined`. Own properties and inherited data, such as
  a `File`'s `size`, read as before. `collectDependencies` now reports a field
  named like an `Object.prototype` member instead of skipping it.

  The README now matches the code. Its function list named functions that never
  existed (`if`, `number`, `date`, `formatDate`) and missed real ones (`ifElse`,
  `toNumber`, `formatCurrency`), and a test now keeps the two in step. It no
  longer claims that a cycle between computed fields throws when the form is
  built, or that the step budget stops a hostile expression from hanging
  evaluation: the budget counts syntax nodes, and nested `replace` calls can
  still produce millions of characters.

- An expression is parsed once. Every evaluation parsed its text again, so a form recomputing its computed fields and conditions on each keystroke parsed each of them every time; the tree is now kept (up to 500, cleared when full) and reused. `parse()` returns that shared tree: read it, never change it. Limits still apply to each evaluation, a reused tree's included.
- Adds pipes and `{{ }}` templates for workflow settings: `evaluatePipeline`, `renderTemplate`, `templateValue`, `templateIssues`, `templatePaths`, `builtInPipes` and `workflowFunctions`. Forms don't read pipes unless asked: by default `evaluateExpression` reads `|` as bitwise OR, and fields named like a pipe are tracked as dependencies.
- A date-time without a zone, as a date-time field holds it (`2026-03-01T09:30`), is read as the clock time written. `new Date()` read it in the zone of whichever machine ran the expression, so a browser and a server worked out different days, times and weekdays from the same answer. `dateIn`, `timeIn`, `weekday` and `daysBetween` now read it as written (and ignore `timeZone` for it), and `addDays` and `addHours` move it on that clock and return it in its own shape (`2026-03-02T09:30`, seconds kept where it has them). `year()` of an instant is its year in UTC, as the other date functions read an instant by default, rather than the machine's local year, and `daysBetween()` without a zone reads an instant as itself.
- Every package declares the Node versions it is tested on (`engines.node: >=22`); CI runs on Node 22 and 24 and releases on Node 24. Node 20 reached end of life on 30 April 2026.
- A template whose `maxRenderMs` runs out inside one of its expressions now says so — "The template took longer than 50 ms" — instead of naming the fraction of a millisecond that expression had left ("took longer than 0.23 ms"), which also slipped past hosts that recognise the template's message.
