---
'@kraftwizard/forms-components': patch
---

Take only ink for a signature, and keep the pad in step with its value.

Lifting the pen saved the canvas whenever a press had started, even without
moving, so a tap satisfied `required` and read "Signed" — a blank signature
accepted on consent and contract forms. A press now saves only once the pen has
drawn. The pad also redraws whenever its value changes from outside — a form
reset left the old ink on screen, a repeater row showed another row's signature
after a delete, and a value that arrived after the form rendered never
appeared — and it draws through Pointer Events, so mouse, touch and pen take one
path and a stroke that leaves the pad still ends.
