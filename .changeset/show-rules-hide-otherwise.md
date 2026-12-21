---
'@kraftwizard/forms-core': patch
---

Make "Show this field when…" rules hide the field otherwise.

A `show` action only ever set a field's visibility to `true`, the value it
started with, so a rule with no `else` hid nothing. The designer's "Add
condition" writes exactly that — a `then` and no `else` — so "Show Team size
when Plan is team" left Team size on screen for every plan. `enable` without
an `else` never disabled anything, for the same reason.

A `show` or `enable` rule with no `else` now also means "and otherwise not":
the field starts hidden (or disabled) and the rule reveals it. Several such
rules are alternatives, so any one that holds shows the field. A `hide` or
`disable` rule still leaves the field shown and enabled while it does not
hold, rules still apply in order with the later one winning, and an explicit
`else` decides for itself.

The design canvas now draws every field whatever its conditions say, so an
author can still see and select a field that a rule hides until it holds.
