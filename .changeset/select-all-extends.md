---
'@kraftwizard/forms-components': patch
---

"Select all" in a checkbox group or multi-select adds to what was picked instead of replacing it — up to `maxSelections`, so the user's picks no longer give way to the first options — and neither it nor "Clear all" drops a locked (disabled) option that was already selected.
