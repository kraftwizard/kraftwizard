---
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-builder': patch
---

A field dropped onto a Columns block, in the gap around its columns, goes into its last column. Columns now declares the children it lays out (`allowedChildTypes`: Column, Cell and Header Cell), as Tabs and Wizard do, so the designer routes anything else into a column; it sat beside the columns instead, and the block turned into a grid of cells. A field is never routed into a Header Cell, which holds none. The toolbar's Canvas width sets the canvas's width: Tablet is 768px and Mobile 375px, with a phone's margins, so a half-width row stacks there as it will on a phone; it only set the preview's size, so the canvas stayed as wide whichever was chosen. The designer's own buttons no longer show the browser's grey, raised button on a page with no CSS reset: a column's remove button, Add Column and the preview's device and close buttons were. A zero-specificity reset gives them a transparent background, no border of the browser's and the designer's font; the form on the canvas, and a host's button in it, are left alone.
