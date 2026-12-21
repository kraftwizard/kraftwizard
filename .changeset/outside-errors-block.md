---
'@kraftwizard/forms-core': minor
---

Errors set with `setError` / `setErrors` — a server's answer, an action's — now stay on their field until the user changes it, and block submit meanwhile (unless the field is hidden or disabled). Validation used to overwrite them, and they never blocked, so a rejected form could be sent again unchanged.
