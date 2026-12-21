---
'@kraftwizard/forms-builder': minor
---

Export PDFs in any script, with the values entered.

- `font` option (`{ family, normal, bold? }`, base64 TrueType): Hindi,
  Chinese, Arabic, Cyrillic or Greek labels printed as `????` because
  jsPDF's Helvetica draws only Windows-1252. With a font that covers them,
  text is drawn as written.
- Without a font, the whole of Windows-1252 is drawn: €, curly quotes,
  dashes, bullets, ellipses and ™ were replaced or turned into `?`.
- Control characters become spaces instead of disappearing ("first
  linesecond line").
- `values` option, and the preview's Export PDF passes what was entered —
  it printed an empty form whatever had been typed.
- A PDF exporter chunk that fails to load is reported in the toolbar and the
  preview instead of failing silently.
- Exporting under Node's ESM failed with "jsPDF is not a constructor".

Not yet: right-to-left layout and complex-script shaping (jsPDF draws
Devanagari conjuncts and Arabic letters unjoined), and splitting a field
taller than a page across pages.
