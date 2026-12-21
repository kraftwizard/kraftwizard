---
'@kraftwizard/forms-core': patch
---

After a failed submit, focus lands on the first control of an invalid checkbox group, repeater, table or matrix rather than on its container (which cannot take focus), the error count is announced again on every failed submit, and a collapsed container drawn after the submit — inside the wizard step it moved to — opens over its error.
