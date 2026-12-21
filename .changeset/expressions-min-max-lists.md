---
'@kraftwizard/expressions': patch
---

`min()` and `max()` read a list's items: `max(prices)` read the list as one number and gave 0. A list among other arguments counts its items too, a list of any length works (the values are folded, not spread into the call), and nothing to compare gives 0, as `sum` does.
