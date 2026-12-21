---
'@kraftwizard/expressions': patch
---

An expression is parsed once. Every evaluation parsed its text again, so a form recomputing its computed fields and conditions on each keystroke parsed each of them every time; the tree is now kept (up to 500, cleared when full) and reused. `parse()` returns that shared tree: read it, never change it. Limits still apply to each evaluation, a reused tree's included.
