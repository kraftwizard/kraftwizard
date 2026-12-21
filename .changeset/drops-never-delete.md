---
'@kraftwizard/forms-builder': patch
---

A drag can no longer delete the field being dragged.

Drop targets were told apart by their ids — `canvas`, `container-<id>` — so a
field whose own id began `container-` was taken for the body of a container
that did not exist. And moving a field removed it before checking that its
destination existed, then saved the result: the field, or a whole container
with everything in it, disappeared.

Drops are now routed by what each target registered itself as, under ids no
field is likely to take; a drop on anything else does nothing. `placeField`
(and `moveFieldTo`) leave a field where it is when the destination is not in
the form.
