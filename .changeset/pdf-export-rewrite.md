---
'@kraftwizard/forms-builder': patch
---

Rewrite PDF export so it renders the actual form.

The old layout mixed units and shapes, producing a page that did not resemble
the form it came from:

- **Every control was drawn on top of its own label.** The document is created
  with `unit: 'mm'` but the code used `fontSize` — points — directly as a
  distance, offsetting each box ~11mm upward.
- **Column widths were divided by the span twice.** A three-column row computed
  57mm per field and then re-applied the span inside the field renderer, drawing
  each at 19mm with the text wrapped and spilling out of the box.
- **Static content was framed as an input.** Spacers, HTML blocks and headings
  each got an empty text box, so the export read as a form of blank fields.
- **`????????`** — a password placeholder, superscripted dilutions (`10⁻¹`) and
  a summation (`ΣC / ΣV`) all fell outside Latin-1 and became question marks.
- Long button labels were clipped by a fixed-width pill.

The layout now measures in millimetres throughout, applies each field's column
span once, decides between a control and a note from the registry's `isInput`,
transliterates common non-Latin-1 characters, and sizes buttons to their text.
Matrix and table fields render as real grids, containers as titled frames, and
each page carries a "Page n of m" footer. Output remains vector text — selectable
and searchable, not a screenshot — and still needs no DOM, so it runs server-side.

Also adds a `PDFExportConfig.pageNumbers` option (default `true`).
