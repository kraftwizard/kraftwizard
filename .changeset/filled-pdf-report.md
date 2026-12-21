---
'@kraftwizard/forms-builder': minor
---

The PDF export prints a filled report. With `values`:
- **tables** print their rows, the headers above their columns, units, decimals and totals, across pages when long, with the headers again on each;
- **matrices** mark their answers;
- **repeaters** print each item with its own answers;
- **signatures** print their picture, from a PNG or JPEG data URL only, never fetched; without one, the box holds the text `approvals` gives for the signature's name (who approved it and when, say), and is otherwise empty, with no placeholder and no words of the report's own about signing;
- **a form's `document`** header, number, revision, issue date and footer go on every page.

The paper is always light, and a `font` draws every piece of text, the document's header and footer and table units and cells included. A table used to print one empty row, a matrix its empty boxes, and a repeater its empty template. A blank form's signature no longer says “Sign here”: it is the same empty box.

The `pdf-export` entry's size budget goes from 6 kB to 6.2 kB (6,348 B) for the report, approved by the founder on 2026-11-10.
