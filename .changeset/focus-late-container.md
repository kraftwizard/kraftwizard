---
'@kraftwizard/forms-core': patch
---

After a failed submit, focus reaches the first invalid control even when the container holding it — a collapsed panel, a closed tab — opens later than the two frames the form waited for. On a busy page it did not, and focus went nowhere.
