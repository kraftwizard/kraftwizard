---
'@kraftwizard/forms-core': patch
---

Stop required fields inside a hidden section from blocking submit.

Validation consulted only a field's own conditions. A field inside a Panel,
Card, Tab, Wizard step, Column or any other container that a condition hides
has none of its own, so it stayed required while the renderer drew nothing:
"Company details", shown only when "I am a business" is ticked, made the form
impossible to submit for everyone else, with the error attached to a control
that was not on screen.

A field is now validated only while it and every container around it are
visible. The same holds inside a repeater's item template, where a section's
condition reads that item's values.

`walkValueFields` now passes each field's enclosing containers, outermost
first, as a second argument to its callback.
