# Templates and expressions

Settings read data from earlier steps with `{{ }}`. Conditions and templates use one language: the allowlist interpreter in `@kraftwizard/expressions`, the same one forms use, with pipes added (Q2). Nothing in a definition can run code.

```text
Hi {{ form.fullName | first }}, your score is {{ score.value }}.
{{ form.company | default:"—" | upper }}
{{ score.value >= 70 && contains(form.company, "Labs") }}
```

## Templates

A template is text with any number of `{{ expression }}` parts.

- `{{` opens an expression and the next `}}` outside a string closes it. An unclosed `{{` or an empty `{{ }}` is an error.
- A setting whose whole value is one `{{ }}` (surrounding spaces aside) **keeps the value's type**: `{{form.goals}}` is a list, `{{score.value}}` a number. Any other template renders to text.
- When rendering to text, `null` and missing values become empty text, objects and lists become JSON, everything else its string form.
- Where a setting is used decides any further encoding: in an HTML email body, values are HTML-escaped; in a URL, percent-encoded; in a JSON body, JSON-encoded, so a value can't add or change fields.

## Expressions

The grammar is jsep's, restricted by an allowlist. The full published grammar, generated from the interpreter's own allowlist, is [grammar.md](grammar.md); in short:

| Allowed | Examples |
|---|---|
| Literals | `70`, `"Labs"`, `'x'`, `true`, `null`, `[1, 2]` |
| Names and members | `form.company`, `list[0]`, `form["work email"]` |
| Unary | `!x`, `-x`, `+x` |
| Arithmetic, comparison | `+ - * / % **`, `== != === !== < <= > >=` |
| Logic | `&& || ??` (short-circuiting) |
| Conditional | `a ? b : c` |
| Calls | `name(args)` — only a function in the allowlist, called by name |

Not allowed: assignment, `new`, function literals, `this`, method calls (`x.toUpperCase()`), and the names `__proto__`, `constructor` and `prototype`. Members read own data and never hand out an inherited method. A missing name or member is `undefined`, never an error.

Every evaluation has a budget: 256 levels of nesting, 10,000 syntax nodes, 100 ms, and no produced string over 1,000,000 characters or list over 100,000 items. Past any of them, the expression fails with an error instead of running on.

### Pipes

`value | name` applies a pipe to the value on its left; `value | name:a, b` passes arguments. `x | f:a | g` is `g(f(x, a))`.

A pipeline is split at each `|` outside strings, brackets and parentheses, and never at `||`. The pieces are ordinary expressions. Because of this, bitwise OR (`|`) isn't available inside `{{ }}`; nothing in workflows needs it.

| Pipe | Returns |
|---|---|
| `lower`, `upper`, `trim` | The text lower-cased, upper-cased or trimmed |
| `first` | The first word of text, or the first item of a list |
| `domain` | The domain of an email address or URL |
| `default:value` | `value` when the input is empty (`null`, `""`, `[]`, `{}`) |
| `round:places` | The number rounded |
| `number` | The input as a number (0 when it isn't one) |
| `currency:"EUR", locale` | The number formatted as money |
| `count` | A list's length; 1 for any other non-empty value |
| `join:", "` | A list's items as text |
| `json` | The value as JSON |

### Functions

The shared vocabulary of `@kraftwizard/expressions` — `abs ceil floor sqrt round min max pow sum avg count concat upper lower trim len substring replace split join contains startsWith endsWith ifElse isEmpty coalesce toNumber toString toBoolean formatNumber formatCurrency now today year daysBetween` — plus `domain(x)` for workflows. An unknown function or pipe is an error when the definition is validated, not when it runs.

## What an expression can read

| Name | Holds | Where |
|---|---|---|
| `<stepId>` | That step's output (shapes in [steps.md](steps.md)). The trigger's ID holds the run's input. | Only steps that always or may run before this one: `validate()` reports any other as `ref.order` |
| `vars` | Values stored by Set variable, by name | Everywhere; a name not yet set is `undefined` |
| `run` | `id`, `startedAt`, `version`, `mode` (`production` or `test`) | Everywhere |
| `env` | Constants the host passes to the runtime | Everywhere |
| `secrets` | The tenant's secrets, by name, from the credentials adapter. Usable in settings; redacted from every output, log, event and error | Everywhere |
| `item`, `index` | The current item and its position (from 0) | Only inside a For each body |

A step that may not have run — on a branch the run didn't take — reads as `undefined`, and `| default:` covers it.
