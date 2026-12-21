---
'@kraftwizard/forms-builder': minor
---

The designer's `--kwfb-*` chrome tokens are public API. The README lists the 55 a host may set — surfaces, text, accent, borders, status colours, radii, shadows, fonts, motion, spacing and panel sizes, plus `--kwfb-font-family` — with their dark and light values and what each colours, and says where to set them (`.kwf-builder, .kwf-builder-layer`, after the designer's stylesheet; `[data-kwfb-theme='light']` for the light theme). A test holds the table to what `builder.css` declares. The focus rings and the older `--kwfb-bg-primary`, `-secondary` and `-surface` names are not part of it.
