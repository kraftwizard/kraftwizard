---
'@kraftwizard/forms-builder': patch
---

The rules editor no longer passes off what it cannot edit as something else: an action it has no control for (`setProps`) or an unknown operator is shown as written instead of as "Show" or "Equals", and a rule's `and`/`or` conditions, `then.target`, `setProps` props and `else` branch are listed under the rule ("Also, kept as written: …"). Validation limits keep decimals and show a limit of 0 (they went through `parseInt` and `|| ''`).
