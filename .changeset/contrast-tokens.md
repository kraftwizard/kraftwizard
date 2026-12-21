---
'@kraftwizard/forms-themes': minor
'@kraftwizard/forms-components': patch
---

Meet WCAG AA contrast in every theme, light and dark.

Measured from the tokens, alert text on its tint was 1.6–4.5:1, placeholders
about 2.3:1, input borders 1.3:1, focus rings at 20–50 % opacity under 2:1 —
and the default theme's focused button showed a 1.1:1 glow. Material's filled
buttons put white text on a 3.1:1 blue.

New tokens, defined by every shipped theme and by dark mode:

- `--kwf-control-border` — the edge of inputs, selects, checkboxes, radios,
  switch and slider tracks: 3:1 against the background. `--kwf-border` stays
  for dividers and cards.
- `--kwf-success-text`, `--kwf-warning-text`, `--kwf-error-text`,
  `--kwf-info-text` — alert text, error messages and the required marker:
  4.5:1 on the background and on the status colour's tint. Without them a
  theme draws text in the status colour, as before.
- `--kwf-text-placeholder` (now used by the components) — placeholders at
  4.5:1, no longer secondary text at 60 % opacity.

Changed values: secondary text and placeholders are slightly darker in the
light themes (4.5:1 on surfaces too); Bootstrap's focused-input border is the
solid primary; Material gains `--kwf-primary-solid`. Focus rings are drawn in
the solid primary (inputs: a 2px primary edge), buttons in the themes get a
solid offset ring instead of the pale glow, and alerts drop the 70–90 %
opacity on their text and dismiss button.
