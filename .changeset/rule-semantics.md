---
'@kraftwizard/forms-core': minor
'@kraftwizard/forms-builder': patch
---

Built-in rules check what they say. `pattern` must match the whole value, as HTML's `pattern` does (`[0-9]{5}` no longer accepts "abc12345xyz"), and takes `flags` (`i`, `m`, `s`, `u`). `minLength` / `maxLength` on a list count the items chosen. `required` accepts `false` as the answer to a choice; only a tick box or switch must be `true`. Generated Zod schemas anchor patterns the same way.
