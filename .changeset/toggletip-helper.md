---
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-core': patch
---

A field's tooltip opens on a click or tap (it was hover-only, so out of reach on touch screens) and is read as part of the control's description; helper text stays visible, and described, while an error shows — it was hidden exactly when its format rules were needed. `useFieldA11y` takes the tooltip as `tip`.
