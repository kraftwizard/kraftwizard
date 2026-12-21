# @kraftwizard/forms-themes

## 0.2.0

`@kraftwizard/forms-themes` holds the stylesheets for KraftWizard forms: `default.css` as the base for every form, plus bootstrap, material, compact and dark themes, all driven by `--kwf-*` tokens. This first release meets WCAG AA contrast in every theme, light and dark.

**Highlights**

- WCAG AA contrast throughout, with new tokens `--kwf-control-border`, `--kwf-text-placeholder` and `--kwf-success-text`, `--kwf-warning-text`, `--kwf-error-text` and `--kwf-info-text`.
- Filled-control tokens `--kwf-primary-solid`, `--kwf-primary-solid-hover`, `--kwf-on-primary`, `--kwf-secondary-solid` and `--kwf-error-solid` keep white text readable, and each falls back to its colour, so a theme that sets only `--kwf-primary` still works.
- Several themes can share a page: each theme's rules are scoped to `[data-kwf-theme="<name>"]`, so they no longer leak into other forms and override the base whatever the load order.
- Focus rings are drawn in the solid primary colour instead of a pale glow.

**Upgrading:** this is the first published release, so there is nothing to migrate. If you tried a preview build, the details below include a migration note for each change that affects it.

The full list of changes follows.

### Details

#### Minor Changes

- Readable text on secondary and danger buttons, and on primary-coloured text.

  White text sat on the raw secondary and error colours — 3.3:1 and 3.7:1 in
  the material theme, 2.4:1 and 3.7:1 in dark — and material's primary blue was
  3.1:1 as text on outline buttons and the active tab.

  - New tokens `--kwf-secondary-solid` and `--kwf-error-solid`, fills chosen for
    white text like `--kwf-primary-solid`; both fall back to their colour.
    Material and dark set them; the secondary and danger buttons use them and
    darken on hover instead of fading.
  - Material's `--kwf-primary` is blue 700 (#1976d2).

- Meet WCAG AA contrast in every theme, light and dark.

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

#### Patch Changes

- Every package declares the Node versions it is tested on (`engines.node: >=22`); CI runs on Node 22 and 24 and releases on Node 24. Node 20 reached end of life on 30 April 2026.
- Filled surfaces follow the primary colour: `--kwf-primary-solid` is
  `var(--kwf-primary)` in light themes and derived from it in dark ones, so a
  changed primary colours buttons and checked controls too.
- Theme stylesheets style only their own forms.

  The bootstrap, material, compact and dark stylesheets carried unscoped rules
  for `.kwf-input`, `.kwf-button`, `.kwf-field` and `.kwf-label`, so a page that
  imported several themes applied them all to every form — bootstrap's focus
  glow on a material form, material's underlined inputs on a bootstrap one — and
  importing `dark.css` turned every input grey, in light mode too. Each theme's
  rules are now scoped to `[data-kwf-theme="<name>"]` (dark's to wherever its
  palette applies), and so also override the base reliably whatever order the
  stylesheets load in. `default.css` remains the base for every form.

- New theme tokens for filled controls. `--kwf-primary-solid`, `--kwf-primary-solid-hover` and
  `--kwf-on-primary` style filled surfaces (buttons, selected steps, checked
  boxes) and the text on them. They are separate from `--kwf-primary`: in a dark
  theme, an accent light enough to read on the page is too light to carry white
  text (3.1:1). Each falls back to the accent, so an existing theme that sets
  only `--kwf-primary` looks the same. `--kwf-text-disabled` is for disabled text.
  Using the `--kwf-disabled` surface colour for text made the Wizard's Previous
  button 1.07:1.
