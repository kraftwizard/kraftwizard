---
'@kraftwizard/forms-core': patch
---

A computed field whose expression fails now applies its `onError` policy: by default it takes `defaultValue`, or `null`. It used to keep its last good value, which was then submitted as if current. `onError: 'throw'` logs the error and keeps the value.
