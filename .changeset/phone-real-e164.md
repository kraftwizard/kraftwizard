---
'@kraftwizard/forms-components': patch
---

Store phone numbers as valid E.164.

- The national trunk prefix is dropped: with +44, "07911 123456" was stored as
  `+4407911123456`, which SMS and voice providers reject; it is now
  `+447911123456`. Italy, San Marino and the Vatican, where the leading 0 is
  part of the number, keep it.
- A North American (+1) number takes ten digits, not fourteen.
- A number pasted with another country's code — "+44 7911…" into a +1 field —
  is refused instead of being stored as `+1447911…`.
- Reformatting no longer throws the caret to the end: it stays after the digit
  just typed or removed.
