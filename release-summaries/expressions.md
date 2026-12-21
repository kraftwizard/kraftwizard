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
