---
'@kraftwizard/forms-themes': minor
'@kraftwizard/forms-components': patch
---

Readable text on secondary and danger buttons, and on primary-coloured text.

White text sat on the raw secondary and error colours — 3.3:1 and 3.7:1 in
the material theme, 2.4:1 and 3.7:1 in dark — and material's primary blue was
3.1:1 as text on outline buttons and the active tab.

- New tokens `--kwf-secondary-solid` and `--kwf-error-solid`, fills chosen for
  white text like `--kwf-primary-solid`; both fall back to their colour.
  Material and dark set them; the secondary and danger buttons use them and
  darken on hover instead of fading.
- Material's `--kwf-primary` is blue 700 (#1976d2).
