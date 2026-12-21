# Expression grammar

> Generated from `expressionGrammar` in `@kraftwizard/expressions` — the same sets the interpreter checks — by `npm run spec:grammar`. Don't edit by hand.

Nothing in a workflow definition can run code. Every `{{ }}` and every condition is parsed by [jsep](https://github.com/EricSmekens/jsep) and then evaluated by an allowlist interpreter that accepts only what this page lists; anything else is an `ExpressionError`, and a step whose template fails it fails with `expression.invalid`.

## Templates

```text
template   = { text | "{{" pipeline "}}" }
pipeline   = expression { "|" pipe }          (a "|" inside "||" or a string doesn't split)
pipe       = name [ ":" argument { "," argument } ]
```

## Expressions

| Syntax node | Examples |
|---|---|
| `Literal` | `70`, `"Labs"`, `true`, `null` |
| `Identifier` | `form`, `vars` |
| `MemberExpression` | `form.company`, `list[0]`, `form["work email"]` |
| `CallExpression` | `upper(form.name)` — a name from the function list only |
| `UnaryExpression` | `!done`, `-x` |
| `BinaryExpression` | `score >= 70 && plan == "pro"` |
| `ConditionalExpression` | `vip ? "fast" : "normal"` |
| `ArrayExpression` | `[1, 2, 3]` |

Anything else — assignment, `new`, function and arrow literals, `this`, template literals, sequences, `with`, object literals — is refused.

- **Unary operators:** `-` `+` `!` `~`
- **Binary operators:** `&&` `||` `??` `+` `-` `*` `/` `%` `**` `==` `!=` `===` `!==` `<` `>` `<=` `>=` `&` `|` `^` `<<` `>>` (`&&`, `||` and `??` short-circuit)
- **Calls:** only a bare name that is one of the functions below. A method call such as `x.toString()` is refused.
- **Names:** an unknown name is `undefined`, not an error. Names inherited from `Object.prototype` (`valueOf`, `hasOwnProperty`…) are unknown, and inherited methods are never handed out.
- **Forbidden names**, as a name or a property: `__proto__` `constructor` `prototype`.

## Limits

| Limit | Value |
|---|---|
| Nesting depth | 256 levels |
| Evaluation steps | 10,000 per expression |
| Time | 100 ms per expression |
| Text produced | 1,000,000 characters |
| List produced | 100,000 items |
| Exponent | ±1,000 |

## Functions

`abs` `avg` `ceil` `coalesce` `concat` `contains` `count` `daysBetween` `domain` `endsWith` `floor` `formatCurrency` `formatNumber` `ifElse` `isEmpty` `join` `len` `lower` `max` `min` `now` `pow` `replace` `round` `split` `sqrt` `startsWith` `substring` `sum` `toBoolean` `toNumber` `toString` `today` `trim` `upper` `year`

## Pipes

`count` `currency` `default` `domain` `first` `join` `json` `lower` `number` `round` `trim` `upper`

## Names a step can read

A step's own ID and the IDs of steps before it, and these namespaces, which can't be step IDs: `vars` `run` `env` `secrets` `item` `index`. `item` and `index` exist only inside a For each. `secrets.*` values are resolved only while a step runs and never appear in outputs, events or logs.
