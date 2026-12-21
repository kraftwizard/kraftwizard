---
'@kraftwizard/forms-core': patch
---

The `email` rule no longer slows down on long input. Its pattern backtracked quadratically, so a value such as `a@` followed by 40,000 dots took 24 seconds to check, on a server too. The check now splits on the `@` instead, accepting exactly the addresses it accepted before, and refuses an address longer than the 254 characters SMTP carries.
