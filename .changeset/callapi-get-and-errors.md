---
'@kraftwizard/forms-core': patch
---

`callApi` sends no body with `GET` or `HEAD`, so those requests no longer fail every time, and hands an error response to the action named in `onError` instead of to `onSuccess`. Both get the parsed body (`null` when empty) and the status.
