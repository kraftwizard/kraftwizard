---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Author-facing text stays in the designer: an empty slot no longer shows "Drop content here" in a published form (it shows its `fallbackText`, or nothing), and an embedded form with nothing to embed no longer tells the person filling it in to "Set a form URL". Settings that did nothing are fixed or withdrawn: a cell's vertical alignment now works (cells are grid items, where `vertical-align` had no effect); the designer no longer offers a header cell's "Sortable" or an embedded form's "Use this form's theme" (`inheritTheme` is deprecated and has no effect). A breadcrumb's `maxItems` now keeps that many crumbs — it showed one or more fewer.
