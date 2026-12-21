---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Alerts are quieter and say what they are: info and success alerts are `role="status"` (only warnings and errors interrupt as `role="alert"`), each states its type to screen readers instead of relying on colour and an unlabelled icon, the Dismiss button is translated (new `ui.dismiss` and `ui.alert*` catalogue keys in en/es/fr), and dismissing moves focus to the next control instead of dropping it on the page.
