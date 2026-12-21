---
'@kraftwizard/forms-core': patch
---

Compute derived values in the store, so loops cannot take the page down.

Each mounted field wrote its own computed value, and its `setValue` rule's
value, from a React effect. Nothing ordered them or noticed a loop: `a = b + 1`
beside `b = a + 1`, or two `setValue` rules undoing each other, ping-ponged
until React threw "Maximum update depth exceeded" and unmounted the form — and,
with no error boundary, the host page. A computed list (`split(fullName, " ")`)
was a new array on every evaluation, so it never settled either. Fields that
were not mounted were never computed: a total on a wizard step the user was not
on, or a repeater row's own `qty * price`, was submitted stale. And computing
on load marked the form dirty and called `onChange` before anyone typed.

The form store now derives computed values and `setValue` rule values in the
same update as the change that caused them, pass by pass until nothing
changes, comparing lists and records by content. Computed fields whose
declared `dependencies` form a cycle are named in a console error and left
alone; a loop through undeclared dependencies or rules stops once a pass limit
is reached and the form keeps its last values. Repeater rows compute their own
fields, values derived on load are part of the initial state rather than edits,
and `self` in an expression now reads the field's own value by its name.
