---
'@kraftwizard/forms-core': minor
---

**Behaviour change:** the `isEmpty` and `isNotEmpty` conditions read an answer of only spaces as empty, as `required` and a table's totals do, so blank means one thing everywhere. A rule on `isEmpty` now fires for `"   "`, and `isNotEmpty` no longer does. An ordering comparison such as `lt` gives no answer for it, as for an empty value.
