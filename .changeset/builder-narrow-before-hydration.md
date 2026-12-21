---
'@kraftwizard/forms-builder': patch
---

At narrow widths the designer's server-rendered HTML no longer paints its panels docked before hydration. The server can't measure the designer, so it rendered the wide layout and a phone showed both panels until hydration snapped them away as drawers; until it has measured itself, the designer now hides the panels that will be drawers by the window's width (under 1180px the palette, under 900px the inspector).
