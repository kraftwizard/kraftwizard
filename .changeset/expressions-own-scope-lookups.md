---
'@kraftwizard/expressions': patch
---

Resolve names only from the scope's own properties.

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
