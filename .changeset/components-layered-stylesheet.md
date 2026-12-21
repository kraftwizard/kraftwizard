---
'@kraftwizard/forms-components': minor
---

`@kraftwizard/forms-components/styles.layer.css`: the same rules as `styles.css`, inside a `kwf` cascade layer placed after `base` and before `components` and `utilities`. In an app on Tailwind v4, whose Preflight is in `base` and utilities in `utilities`, the form's unlayered rules beat the app's utilities, so a `bg-*` on a field did nothing; with the layered file they win, and the Preflight still doesn't restyle the form. Import it before your own CSS. `styles.css` is unchanged and stays the default: its rules beat an app's global `button {}` or `input {}`, which a layered stylesheet would lose to.
