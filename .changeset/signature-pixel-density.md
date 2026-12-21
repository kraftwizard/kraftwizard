---
'@kraftwizard/forms-components': patch
---

Draw signatures at the screen's pixel density.

The canvas had one bitmap pixel per CSS pixel, so on a phone or a Retina
screen strokes were drawn at half or a third of the resolution and blown up —
blurry on screen and in the PNG filed with the form. The bitmap now matches
`devicePixelRatio` (up to 3×) and drawing stays in CSS pixels; a stored
signature from any screen is drawn into the same area.
