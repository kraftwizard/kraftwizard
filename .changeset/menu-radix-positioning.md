---
'@kraftwizard/forms-components': patch
---

Menus leave positioning to Radix: the stylesheet no longer makes the dropdown and submenus absolutely positioned (which made Radix measure an empty box, so menus ran off the screen instead of flipping), and both keep 8px from the viewport edge.
