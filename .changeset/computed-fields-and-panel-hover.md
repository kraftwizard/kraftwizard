---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Make computed fields actually compute.

`FieldDefinition.computed` was declared in the schema type, surfaced by the code
generator and editable in the designer, but the renderer never evaluated it — a
field with an expression simply stayed empty. It is now applied on render and
recomputed when its inputs change, including chains where one computed field
feeds another (an invoice total that depends on a computed tax).

Evaluation still goes through the injected evaluator, so a form with no computed
fields never pulls in the parser:

```ts
import { evaluateExpression } from '@kraftwizard/expressions';
import { setExpressionEvaluator } from '@kraftwizard/forms-core';
setExpressionEvaluator(evaluateExpression);
```

With no evaluator installed the field keeps whatever value it had and warns,
rather than being blanked.

Fix a collapsible panel turning white on hover. `PanelField` carried a
hardcoded `hover:bg-gray-100`, a fixed near-white from Tailwind's palette, so
hovering a section header in a dark theme flashed it almost pure white and made
its own label unreadable. The hover now mixes the text colour into the surface,
which moves the right direction in either theme.
