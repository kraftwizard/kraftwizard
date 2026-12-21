---
'@kraftwizard/forms-core': patch
---

Fields that share a name now all validate the value they share. The last one used to replace the others, so a required "email" next to an optional one let an empty value through. `validateSchema` still reports the duplicate.
