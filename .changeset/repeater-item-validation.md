---
'@kraftwizard/forms-core': minor
'@kraftwizard/forms-components': minor
---

Validate the fields inside each repeater item.

Fields in a repeater's template now keep their own rules in every item. A
required SKU is required on every invoice line. Before this, those rules were
ignored at submit.

- **Errors per item.** Each item field is validated under its own path
  (`lines.0.sku`), and its error shows under its own control. A failed submit
  is blocked and `onError` reports each item by path, e.g.
  `{ 'lines.1.sku': 'This field is required' }`. `itemFieldPath()` builds the
  same key.
- **Errors move with their item.** Reordering or removing an item keeps each
  error attached to the item it describes. The new store action
  `remapItems(containerKey, order)` does this.
- **Conditions per item.** An item field's conditions read that item's own
  fields first. "Show Serial when Type is Hardware" follows each line's Type.
- **Layout containers inside the template now render.** A Panel grouping an
  item's fields renders per item, and its fields hold values and validate.
- Item fields get the registry's `defaultProps` and style overrides, like any
  other field. Each has a unique `name`, so native radios in different items
  no longer act as one group.

New hook: `useFormState(selector)` subscribes a custom component to a slice
of form state. Import it instead of importing `zustand` directly.
`@kraftwizard/forms-components` did the latter without declaring the dependency, which
breaks under strict package managers such as pnpm.
