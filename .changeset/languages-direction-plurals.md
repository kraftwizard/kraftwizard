---
'@kraftwizard/forms-core': patch
---

Right-to-left languages, plural forms and locale fallback.

- Direction follows the language: `ar`, `he`, `ar-EG`, `fa`, `ur` and the
  other right-to-left languages lay out right to left with no locale registered
  for them. They resolved to the English locale's left-to-right, although the
  provider sets `dir` from it.
- A locale code finds its exact locale, else its language, else any registered
  locale of that language: `de` and `de-AT` reach a registered `de-DE`, and
  `es_ES` reads as `es-ES`. Both used to fall back to English.
- A message can carry plural forms (`{ one, other }`, plus `few`, `many` … where
  a language has them), chosen by `Intl.PluralRules` from its `count`; the
  built-in "{count} selected" no longer reads "1 seleccionados".
- `formatDate` writes month names (`MMM`, `MMMM`) and reads each token once:
  `DD MMM YYYY` gave "05 033 2026".
- `formatNumber` puts a negative sign before the currency symbol: "-$1,234.50",
  not "$-1,234.50".
- Error messages already on screen are checked again in the new language when
  the form's language switches; an error a rule did not make (one set by an
  action) is kept.
