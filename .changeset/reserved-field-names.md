---
'@kraftwizard/forms-core': patch
---

A field named like an object property (`constructor`, `toString`, `__proto__`) no longer corrupts the form's state: values, errors and the rest are read as own properties only (a `constructor` field started out holding the Object function) and written as plain keys (`__proto__` replaced the values object's prototype and was dropped from the submit). Schema validation still reports such names.
