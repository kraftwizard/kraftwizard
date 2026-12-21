---
'@kraftwizard/workflow-core': minor
---

**Behaviour change:** the `is empty` and `is not empty` comparisons read text of only spaces, and a list of only blank values such as `["  "]` or `["", null]`, as empty, as the forms' conditions do. A list holding a record is not empty, even a blank row, so a form's repeater showing its starter row still reads as having an entry. A record with no keys is empty, as before. **Migrating:** a filter, branch or route that tested an answer of spaces, or such a list, now takes the other path. Where spaces must count as a value, compare with `equals`.
