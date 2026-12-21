---
'@kraftwizard/forms-components': patch
---

Fields have one solid border on every side on a page with no CSS reset. The stylesheet leaves Tailwind's preflight out, so `border` set a width and no style: a text input kept the browser's `inset` border, darker on its top and left than on its bottom and right, and a radio its button's `outset`. A zero-specificity reset now gives KraftWizard's own elements a solid border style, and its own buttons a transparent background and the form's font, so a table's Add row is no longer on the browser's grey. A host's own elements inside a form, in a custom field or an HTML block, are untouched.
