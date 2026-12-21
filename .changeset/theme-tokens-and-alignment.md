---
'@kraftwizard/forms-components': minor
'@kraftwizard/forms-builder': patch
---

Readable filled controls, consistent icons, and aligned rows.

- The Wizard's Finish button uses the primary colour, not green.
- The Wizard's step captions sit under their circles.
- The designer's muted text and light-theme error colour now meet 4.5:1.

**Alignment and layout.**

- A checkbox or switch in a row beside a stacked-label input now lines up with
  that input, not its label. This comes from the new `labelPlacement:
  'inline'` descriptor flag.
- Colour, Rating, Date and Date Range controls fit quarter-width columns.
- The signature pad follows the theme and the column width.
- Submit and Reset buttons are the same height.

**Icons.** The 📅 emoji, ▼, ↑↓ and × characters are replaced with the library's
line icons, and the icon-only buttons have accessible names.
