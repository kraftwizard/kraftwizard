---
'@kraftwizard/forms-themes': patch
'@kraftwizard/forms-components': minor
---

New theme tokens for filled controls. `--kwf-primary-solid`, `--kwf-primary-solid-hover` and
`--kwf-on-primary` style filled surfaces (buttons, selected steps, checked
boxes) and the text on them. They are separate from `--kwf-primary`: in a dark
theme, an accent light enough to read on the page is too light to carry white
text (3.1:1). Each falls back to the accent, so an existing theme that sets
only `--kwf-primary` looks the same. `--kwf-text-disabled` is for disabled text.
Using the `--kwf-disabled` surface colour for text made the Wizard's Previous
button 1.07:1.
