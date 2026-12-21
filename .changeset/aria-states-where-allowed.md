---
'@kraftwizard/forms-components': patch
---

Put required and read-only states only where ARIA allows them.

Required or read-only, the Date, Time, Date & Time and Date Range triggers put
`aria-required` / `aria-readonly` on a `<button>`, and the Checkbox Group,
Signature, Matrix, Table and colour swatch put `aria-readonly` on a group, a
table or a button — none of which supports them (axe `aria-allowed-attr`,
critical). The accessibility suite only ever rendered each type in its default
state, so it never saw this; it now checks every input type required and
read-only too.

- The picker triggers are comboboxes (with their dialog popup), which carry
  both states.
- A read-only checkbox group marks each checkbox read-only; the colour swatch
  says it is unavailable; groups and tables carry neither attribute.
