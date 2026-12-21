---
'@kraftwizard/forms-components': patch
---

Put the Modal's dialog on screen, above its overlay.

Radix renders a dialog's overlay and its content as siblings, and the
stylesheet only centred the overlay's children. The dialog sat in normal flow
at the end of the form — below the fold in any form of a dozen fields —
painted under a fixed, full-viewport overlay: users saw a grey screen, scrolling
was locked, and any click hit the overlay and closed the dialog.

The dialog is now the overlay's child (Radix's scrollable-overlay
arrangement), centred by auto margins, so it sits in the middle of the
viewport above the page; a dialog taller than the screen scrolls with the
overlay instead of being cut off at the top. Clicking outside it still closes
it unless `closeOnOverlayClick` is off. The `full` size keeps a horizontal
margin only, so it centres vertically like the others.
