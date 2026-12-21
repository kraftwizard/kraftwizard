---
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-core': patch
---

The suggestion lists of the multi-select, autocomplete and tags fields and the colour picker now float outside the field, against it, so a repeater item or a modal no longer cuts them off. Inside a modal they stay part of the dialog, which no longer closes on a pick. Core exports `PortalContainerProvider` so a custom container can do the same.
