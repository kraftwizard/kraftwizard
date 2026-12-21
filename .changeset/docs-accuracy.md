---
'@kraftwizard/forms-core': patch
---

Document the parts of the schema a form cannot be built without.

The reference described `FieldDefinition` with a top-level `label` — which no
component reads — and omitted `name`, `computed`, `actions` and `dependencies`.
Following it produced fields that rendered unlabelled and submitted under
generated ids like `text-1738169400123`. The reference is now accurate, with a
note on the two keys that most often go wrong.

`columnSpan` was undocumented everywhere, so there was no way to learn how to
put two fields on one row — the grid now has its own section, including how it
behaves inside containers and which containers opt out via `ownsChildLayout`.

Also documents computed values and the `setExpressionEvaluator` step they
require, `initialValues` for prefilling, `buttonType` for submit buttons, and
registering custom field types and actions.

The quick-start example's submit button had no `buttonType`, so the first
snippet on the site produced a form that could not be submitted.
