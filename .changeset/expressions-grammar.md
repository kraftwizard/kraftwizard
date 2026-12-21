---
'@kraftwizard/expressions': patch
---

Exports `expressionGrammar`: the node types, operators, forbidden names and limits the interpreter accepts, from the same sets it checks against, so a published grammar can't drift from the code. The interpreter now refuses any operator outside those sets before evaluating it.
