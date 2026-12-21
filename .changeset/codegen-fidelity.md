---
'@kraftwizard/forms-builder': patch
---

Generated code works as given: a component whose title matches an import (`Form Craft`) is named `KraftFormForm` instead of clashing with `KraftForm`; a generated React file can be pasted back into the designer's import, as its header says; the Zod target's install line is `npm install zod`; and a form with `callApi` actions allowlists the hosts they post to (`allowedApiHosts`), without which the action did nothing in the generated app.
