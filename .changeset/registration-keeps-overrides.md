---
'@kraftwizard/forms-components': minor
'@kraftwizard/forms-core': patch
---

`registerAllComponents()` keeps field types and aliases registered by someone else — an app's own `text` or `dropdown` — unless called with `{ override: true }`. The designer registers the set when it loads, and that used to undo an app's types across the page. Removing a type no longer deletes an alias another type has taken, and in development replacing a registered type is reported.
