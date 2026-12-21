---
'@kraftwizard/forms-core': minor
---

Conditions evaluate as documented. `(base AND all of and) OR any of or` — a failing `and` no longer stops `or` from being consulted. Ordering operators compare dates as dates (and accept `'today'`), so "after this date" works, and an empty value no longer compares as 0. `isEmpty` counts a date range with neither end chosen as empty.
