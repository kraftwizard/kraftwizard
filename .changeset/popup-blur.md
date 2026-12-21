---
'@kraftwizard/forms-components': patch
---

Select, date, date-range, date-time and time fields no longer mark themselves touched when their own popup opens, so "Required" no longer appears while the user is still choosing. Focus leaving for anywhere else still checks the field.
