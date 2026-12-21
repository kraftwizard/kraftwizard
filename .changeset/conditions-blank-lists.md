---
'@kraftwizard/forms-core': minor
---

**Behaviour change:** the `isEmpty` and `isNotEmpty` conditions read a list of only blank values, such as `["  "]` or `["", null]`, as empty, as `required` does. A list holding a record is not empty, even a blank row, so a condition on a repeater or a table showing its starter row reads it as having an entry, as before. Here the two differ: `required` reads a list of blank rows as blank.
