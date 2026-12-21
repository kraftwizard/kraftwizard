---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Layout semantics and language: panels, cards, tabs, wizards and wizard steps take a `headingLevel` (2–6; the designer offers it) instead of a fixed `<h3>`/`<h4>`; a labelled panel is a group rather than a region landmark; a tab strip is named after its title; a circular progress is a `progressbar` with its value; "Contains errors", "Breadcrumb", "Home", "Progress", "Dialog", the wizard's step list and "Step n" are translated (new `ui.*` keys in en/es/fr); and a wizard rendered twice no longer repeats its DOM ids.
