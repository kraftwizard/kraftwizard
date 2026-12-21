---
'@kraftwizard/forms-components': patch
---

Make the map field's latitude and longitude boxes typable.

They were controlled through `toFixed(6)`: "40.7" became "40.700000" on the
next keystroke, a leading "-" was reverted, an empty value showed the default
centre while nothing was stored, and editing one coordinate zeroed the other.
Each box now takes what is typed and saves it on leaving the box or on Enter;
the point is stored once both coordinates are there, an edit to one keeps the
other, an empty value shows empty boxes, and an out-of-range number is dropped.
