---
'@kraftwizard/forms-components': minor
---

The colour field reads and saves every notation it offers: `hsl(…)` values show their colour (the swatch stayed black), typed `rgb(…)` and `hsl(…)` text is saved in the field's `format`, and comma or space syntax both work. An untouched colour field is now empty rather than `#000000`, so a required one can fail; without the text input, the swatch is the labelled control.
