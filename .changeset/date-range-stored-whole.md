---
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-core': patch
---

Store a date range only once both ends are chosen.

Picking the start stored `{ start, end: '' }` at once; closing the popup kept
it, and `required` accepted it, so booking and leave forms submitted half-open
ranges. The start is now held in the picker until the end is chosen, and
closing it before then leaves the value as it was.

Presets keep within the field's limits — "Last 7 days" on a field that
disables past dates is just today, and a preset entirely outside the limits is
disabled — and their labels are translated (English, Spanish and French built
in, as `dateTime.last7Days`, `last30Days`, `thisMonth`, `lastMonth`).
