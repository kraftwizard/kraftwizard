---
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-core': patch
---

Jump to any month and year in the date pickers, and clear a chosen date.

The calendar's only way to another month was its arrows, so a birth date
forty years back took some 480 clicks. Its heading is now a month list and a
year list (in the form's language), covering the field's limits or, without
them, 120 years back and 30 ahead; months outside the limits are disabled, and
focus stays in the list while it is used. The date, date-time and range pickers
all share it.

The date picker gains the clear button the date-time and range pickers had: an
optional date, once chosen, could not be emptied. In all three the button now
sits between the value and the calendar icon, which stays at the end of the
field.

New translation keys: `ui.month` and `ui.year`.
