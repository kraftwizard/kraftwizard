---
'@kraftwizard/forms-core': patch
---

The `actions` prop is read when an action runs, so a handler sees the latest render's values (`save: () => api.save(userId)` no longer saves for the first user), and a name you stop passing is no longer registered.
