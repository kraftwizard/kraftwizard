---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-builder': patch
---

Keep fields that set an explicit `row`.

`groupFieldsByRow` numbered implicit rows from 0 in the same map as explicit
`props.row` values, and each new implicit row replaced the row holding its
number. Fields on `row: 0` vanished as soon as an unrowed field followed them,
so the bundled Contact form lost First and Last name and could never be
submitted. A field on `row: 1` was dropped the same way, and an unrowed field
could merge into an explicit row.

An explicit row is a position. Unrowed fields now take the positions left
over, in order, and no row is ever overwritten. The renderer, repeater items,
the builder's canvas and preview, and the PDF export all share this helper.
A `row` that is not a finite number is ignored.

The Event registration template named the unregistered type `multiSelect` and
drew "Unknown field type" in place of its session picker. It now uses
`multiselect`, and the Zod generator maps that type to a list of strings.
