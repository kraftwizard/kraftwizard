---
'@kraftwizard/forms-components': patch
---

Stop the date-time and range pickers' placeholder text sitting on a grey
block. They marked it with `.kwf-placeholder`, which is also the skeleton
component's class (a grey, rounded block). Their placeholder text now uses
`.kwf-value-placeholder`; `.kwf-placeholder` is the skeleton's alone.
