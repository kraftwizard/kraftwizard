---
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-core': minor
---

Right-to-left forms work beyond the `dir` attribute: tabs, menus, selects, radio groups and sliders get the form's direction (Radix cannot read it from the attribute, so their arrow keys and submenus stayed left to right), the calendar's arrow keys follow reading order, directional chevrons flip, and the stylesheet and components use logical properties (start/end) instead of left/right. Core exports `useTextDirection()`.
