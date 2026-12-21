---
'@kraftwizard/forms-components': patch
---

Make the time picker's OK save the time it shows.

With no value the picker's selects showed 9:00 AM, but OK only closed the popup
and choosing 9 again was no change: a user confirmed 9:00 AM and submitted an
empty field. OK now saves the time on show when nothing was chosen yet.
