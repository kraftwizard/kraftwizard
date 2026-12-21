---
'@kraftwizard/forms-builder': minor
---

The PDF export draws ☐, ☒ and ✓ as small vector shapes wherever they're printed: labels, values, table cells, headers and footers. Each is sized and aligned to the text around it, in the same ink, with right-aligned, multi-line and right-to-left text too, so they come out right whatever the font. Helvetica printed them as "?", and Noto Sans has none of them. The rest of the text prints as before.

The `pdf-export` entry's size budget goes from 6.2 kB to 6.5 kB (6,656 B) for this, approved by the founder on 2026-11-10.
