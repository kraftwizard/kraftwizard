---
'@kraftwizard/forms-core': patch
---

Only a field's latest validation writes its error, so a slow async check of an earlier value no longer overwrites the result for the current one. A validator that throws now fails its field with "This field could not be checked" instead of rejecting `validateForm` and leaving `isValidating` stuck at `true`.
