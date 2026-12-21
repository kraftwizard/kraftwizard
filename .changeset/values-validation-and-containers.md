---
'@kraftwizard/forms-core': minor
'@kraftwizard/forms-components': minor
---

Fix containers and values that behaved differently in the published form.

**Behaviour changes:**

- **`required` now rejects `false`.** A required checkbox or switch must be
  ticked, as with HTML's `required`. Before this, an unticked required consent
  box submitted.
- **`required` rejects blank collections.** A list whose items are all empty
  (`[{}]`, `[{ sku: '' }]`) and an object whose values are all empty
  (`{ start: '', end: '' }`) count as empty. A Repeater seeds its `minItems`
  and a Table its `minRows`, so a required one was never `[]` and passed with
  nothing filled in.
- **`Date`, `File` and other non-plain objects are values.** They have no own
  keys, so `required` used to read them as empty.
- **Number fields start as `null`** and store `null` when cleared, instead of
  `''` and `0`. Zero is a real answer, and a cleared field no longer submits
  it.
- **A descriptor's `defaultValue: null` is kept.** `resolveDefaultValue` now
  falls back to `''` only when no default is declared.

**Fixes:**

- **Tabs render their fields.** Content was read from a prop no tab has, so
  every panel was empty. Inactive tabs stay mounted, so their values submit.
- **Repeater takes its item fields from its children,** the fields placed
  inside it in the designer. Each item renders through the registry (a date
  field is a date picker, not a text box), with its own control ids. Values
  are keyed by field name, and `minItems` items are present on load. The old
  `props.fields` still works for hand-written schemas.
- **Alert shows its label as a title above its content.** It used to show one
  or the other.
- **Wizard steps can be opened in the designer,** and Next moves on without
  validating there.
- **`settings.locale` is honoured.** A `locale` prop still overrides it.
- **A nested `KraftForm` inherits an enclosing provider's sanitizer** instead
  of discarding it.
- **HTML and Static Text without a sanitizer show plain text** rather than raw
  tags. Markup is still never rendered unsanitized.

`walkValueFields` is exported for walking only the fields that hold form
values.
