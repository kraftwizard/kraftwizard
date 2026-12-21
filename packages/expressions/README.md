# @kraftwizard/expressions

Expression evaluation for [KraftWizard Forms](https://forms.kraftwizard.com)
computed fields. No `eval`, no `Function` constructor, no `unsafe-eval`.

MIT licensed.

```bash
npm install @kraftwizard/expressions
```

## Why it exists

A computed field means running an expression that came from a form definition —
data, not code you wrote. The obvious implementation is
`new Function('values', 'return ' + expr)`, which is arbitrary code execution
against whoever can author a schema, and which fails outright under a Content
Security Policy without `unsafe-eval`.

This parses to an AST with [jsep](https://github.com/EricSmekens/jsep) and walks
it with an allowlist interpreter. There is no path from an expression to the
host environment, because the interpreter has no case that reaches one.
`parse` returns that tree as an `ExpressionNode`, the type this package
declares for it, so its types compile without jsep's, also in a project with
`skipLibCheck: false`. An expression is parsed once: the next evaluation of the
same text reuses its tree (up to 500 are kept), so a form recomputing on every
keystroke doesn't parse again. The tree `parse` returns is that shared one:
read it, never change it.

## Usage

```ts
import { evaluateExpression } from '@kraftwizard/expressions';
import { setExpressionEvaluator } from '@kraftwizard/forms-core';

setExpressionEvaluator(evaluateExpression);
```

Core holds no evaluator until you install one, so a form with a `computed`
field is inert rather than dangerous if this package was never wired up. Check
with `hasExpressionEvaluator()`.

```ts
{
  id: 'f3', name: 'total', type: 'number',
  props: { label: 'Total', readOnly: true },
  computed: { expression: 'quantity * unitPrice * (1 + taxRate)' },
  dependencies: ['quantity', 'unitPrice', 'taxRate'],
}
```

## What an expression may contain

Literals, identifiers, member access, array literals, the ternary, and the
unary, binary and logical operators. Function calls are permitted **only** for
functions in the scope, called by name: the built-ins below, plus any `extras`
the caller passes.

<!-- functions:start -->
| Function | Returns |
|---|---|
| `abs(x)` `ceil(x)` `floor(x)` `sqrt(x)` | The usual maths on `x` |
| `log(x)` `log10(x)` `exp(x)` | The natural and base-10 logarithms, and `e` to the power `x` |
| `fixed(x, places)` | `x` as text with `places` decimals: `fixed(2.5, 2)` is `"2.50"` |
| `round(x, places?)` | `x` rounded to `places` decimals (default 0) |
| `min(...xs)` `max(...xs)` | The smallest or largest argument, a list's items counted in its place (`max(prices)`); 0 for none |
| `pow(x, y)` | `x` to the power `y` |
| `sum(list)` `avg(list)` `count(list)` | A list's total, mean (0 when empty) or length |
| `sumOf(rows, key)` | The total of one column of rows: `sumOf(lines, "add")`. Blanks count for nothing; `sum(rows)` reads each row as 0 |
| `median(...xs)` `stdev(...xs)` | The middle value and the sample standard deviation, of a list or of the arguments; blanks are left out, and 0 when there is too little to work from |
| `concat(...xs)` | The arguments joined as text |
| `upper(s)` `lower(s)` `trim(s)` | `s` upper-cased, lower-cased or trimmed |
| `len(x)` | The length of a list or of text |
| `substring(s, start, end?)` | The part of `s` from `start` up to `end` |
| `replace(s, search, replacement)` | `s` with every occurrence of the text `search` replaced; `search` is plain text, not a pattern |
| `split(s, separator)` | The parts of `s` as a list |
| `join(list, separator?)` | The items as text, separated by `separator` (default `,`) |
| `contains(x, value)` | Whether a list includes `value`, or text contains it |
| `startsWith(s, prefix)` `endsWith(s, suffix)` | Whether `s` starts or ends with the given text |
| `ifElse(condition, a, b)` | `a` when `condition` is truthy, otherwise `b`. Both are evaluated; use `condition ? a : b` to evaluate only one |
| `isEmpty(x)` | Whether `x` is null, undefined, `''`, an empty list or an object with no keys |
| `coalesce(...xs)` | The first argument that isn't null, undefined or `''` |
| `toNumber(x)` `toString(x)` `toBoolean(x)` | `x` converted to a number, text or boolean |
| `formatNumber(x, locale?)` | `x` formatted for the locale |
| `formatCurrency(x, currency?, locale?)` | `x` formatted as money (default `USD`) |
| `now()` | The current time as an ISO string |
| `today()` | Today's date in local time, as `YYYY-MM-DD` — the form a date field stores |
| `year(date)` | The year of a date, or of a date-time without a zone, as written; of an instant, in UTC |
| `daysBetween(a, b, timeZone?)` | Whole days from `a` to `b`, or 0 if either isn't a date. With `timeZone`, calendar days between the dates a clock there shows |
| `dateIn(date, timeZone?)` | The date a clock in `timeZone` (UTC by default) shows, as `YYYY-MM-DD`; a date alone is returned as it is |
| `timeIn(date, timeZone?)` | The time a clock in `timeZone` (UTC by default) shows, as `HH:mm` |
| `addDays(date, days, timeZone?)` | `days` calendar days later. A date stays a date; a date-time keeps the time a clock in `timeZone` (UTC by default) shows, across a clock change |
| `addHours(date, hours)` | `hours` later, as elapsed time: a date-time without a zone in its own shape, otherwise as an ISO date-time |
| `weekday(date, timeZone?)` | The day of the week, 1 (Monday) to 7 (Sunday) |

A date-time without a zone, as a date-time field holds it (`2026-03-01T09:30`),
is a clock's reading, not an instant: these read it as written and ignore
`timeZone`, `addDays` and `addHours` move it on that clock, and a result comes
back in its own shape (`2026-03-02T09:30`). So the browser and the server
work out the same day and time from the same answer, wherever each runs.
| `domain(x)` | The domain of an email address or URL: `jo@northwind.io` → `northwind.io` |
| `first(x)` | The first item of a list, or the first word of text |
| `default(x, fallback)` | `fallback` when `x` is empty (as `isEmpty`), otherwise `x` |
| `json(x)` | `x` as JSON text |
| `get(x, path, fallback?)` | The value at a dotted path (`"address.city"`) or list of keys inside `x`, or `fallback` when there is none. Reads own properties only |
<!-- functions:end -->

An unknown time zone is an error rather than a silent UTC.

`builtInFunctionNames` lists the functions of the first release, which a
workflow step can't take as its ID. Those added since (`addedFunctionNames`)
aren't reserved, so a definition that already has a step with such an ID
stays valid: there the step wins, and that function isn't available. Every
name an expression may call is in `functionNames`.

An argument that should be a number counts as 0 when it isn't a finite
number, and one that should be a list counts as empty when it isn't a list.

Identifiers resolve only to the scope's own properties. `evaluateExpression`
builds the scope from, in order, the built-ins, the form values, any `extras`,
then `values` and `self`; a later source wins, so a field named like a built-in
hides it, and `extras` hide both. (`@kraftwizard/forms-core` passes helpers of its own
for computed fields this way.) Names inherited from `Object.prototype`, such as
`valueOf` or `hasOwnProperty`, resolve to nothing. There is no `window`, no
`globalThis`, no `process`.

## What is rejected

Assignment, `new`, function literals, tagged templates, `delete`, `void`, the
comma operator, method calls (`obj.method()`), and any name or member key
`__proto__` / `constructor` / `prototype`. Member access reads own properties
and inherited data, such as a `File`'s `size`, but never an inherited method:
`items.map` is `undefined`.

Each evaluation is bounded, and throws an `ExpressionError` past any limit:

| Limit | |
|---|---|
| Nesting | 256 levels |
| Steps | 10,000 syntax nodes visited |
| Time | 100 ms (`maxTimeMs` in `evaluateAst`'s options changes it) |
| Strings | 1,000,000 characters, for any value produced |
| Arrays | 100,000 items, for any value produced |
| Exponents | ±1,000, for `**` and `pow` |

The step count alone bounded an expression's size, not its cost: one `replace`
or `join` can return far more text than it was given, and nesting compounds it.
`replace`, `concat`, `join` and `split` therefore work out the size of their
result before building it, and every other result, including one from a
function you add to the scope, is checked as it is produced. So is a value
turned into text: a list added to text, compared or passed to `json()` counts
its length as it is written and stops at the limit, rather than building
megabytes in one step and checking them after.

The time budget is checked between steps, so a single call into a function you
add can still run past it. Where expressions come from untrusted authors and
others share the machine, as on a server, run them in a worker you can
terminate as well.

```ts
evaluateExpression('constructor.constructor("return process")()', ctx); // throws
evaluateExpression('({}).__proto__.polluted = 1', ctx);                 // throws
```

Use `tryEvaluate` for a `{ ok: true, value } | { ok: false, error, value }`
result instead of a throw (on failure, `value` is the fallback you pass), and
`collectDependencies(expression)` to derive a field's `dependencies` array from
its expression rather than maintaining it by hand.

`&&`, `||` and `??` short-circuit properly — jsep parses them as
`BinaryExpression` rather than `LogicalExpression`, so a naive walker evaluates
both sides.

## Pipes and templates

Workflows interpolate expressions into text settings with `{{ }}`, and use
pipes as shorthand for a function applied to the value on their left: a pipe
is sugar for the function of the same name, so `x | lower` is `lower(x)` and
`x | name:a, b` is `name(x, a, b)`. Every function above is a pipe too
(`x | substring:0, 3`).

```ts
import { renderTemplate, templateValue, evaluatePipeline, builtInFunctions, workflowFunctions } from '@kraftwizard/expressions';

const scope = { ...builtInFunctions, ...workflowFunctions, form: { company: 'Northwind', email: 'jo@northwind.io', goals: ['a', 'b'] } };
renderTemplate('Hi {{ form.company }} ({{ form.email | domain }})', { scope });
templateValue('{{ form.goals }}', { scope });               // keeps the list a list
evaluatePipeline('form.company | default:"—" | upper', { scope });
```

A pipeline is split at each `|` outside strings and brackets (never `||`).
It is one evaluation: the value and every pipe's arguments share one step and
time budget, each pipe counts as a step, and every value a pipe returns is
checked against the size limits above.

The pipes below are those very functions, except four that shipped with
behaviour of their own and keep it, so no template renders differently:
`| count` is 1 for a single non-empty value (`count(x)` counts lists only),
`| join` separates with `", "` (`join(list)` with `","`), `| currency`
defaults to EUR (`formatCurrency(x)` to USD), and `| number` is
`toNumber(x)`.

<!-- pipes:start -->
| Pipe | Returns |
|---|---|
| `\| lower` `\| upper` `\| trim` | The text lower-cased, upper-cased or trimmed |
| `\| first` | The first word of text, or the first item of a list |
| `\| domain` | The domain of an email address or URL |
| `\| default:value` | `value` when the input is empty |
| `\| round:places` | The number rounded |
| `\| number` | The input as a number |
| `\| currency:"EUR", locale` | The number as money |
| `\| count` | A list's length; 1 for any other non-empty value |
| `\| join:", "` | A list's items as text |
| `\| json` | The value as JSON |
<!-- pipes:end -->

`workflowFunctions` is kept for compatibility; `domain` is a built-in now.
Use `templateIssues(text)` to check a template without running it, and
`templatePaths(text)` for the data paths it reads.

### Pipes in form logic

`evaluateExpression` reads `|` as bitwise OR unless it is called with
`pipes: true`; then a top-level `|` is a pipe, and bitwise OR is written in
parentheses, `(a | b)`. A form opts in as a whole with
`settings: { expressionPipes: true }` in its schema, which `@kraftwizard/forms-core`
passes on, so no expression changes meaning by accident.
`collectDependencies(expression, { pipes: true })` reads such an expression.
In a pipe's position a name is always a function, never a field.

## Checking a schema

`schemaExpressionIssues(schema)`, from its own entry so a form doesn't carry
it, finds what would go wrong in a schema's expressions before anyone fills
the form in. Pass it to `validateSchema`, which can't read expressions itself:

```ts
import { validateSchema } from '@kraftwizard/forms-core/server';
import { schemaExpressionIssues } from '@kraftwizard/expressions/checks';

const { valid, issues } = validateSchema(schema, { expressions: schemaExpressionIssues });
```

It reports, as errors, what doesn't parse, `^` written for a power (it is XOR
here; `**` is power), a function that doesn't exist and `sum(a, b)`, which
ignores `b`; and, as warnings, a name no field holds and a column a table
doesn't have.

## Cycles

This package evaluates one expression at a time. It doesn't order computed
fields or detect cycles between them; that is up to whatever evaluates the form,
so keep a computed field from depending on itself, directly or through other
fields.

## Bundle cost

Zero for forms with no computed fields — this is a separate package, so it is
only in your graph if you import it. Roughly 12 kB when you do.

## License

MIT
