---
'@kraftwizard/forms-components': patch
---

Store a formatted number at the precision it shows.

The field kept whatever was typed and only rounded what it displayed: an
integer field showed 3 but stored 2.5, two decimal places showed 20.00 but
stored 19.999, and a percentage stored 0.12300000000000001 for 12.3%. Values
are now rounded to the field's own precision — its decimal places, a whole
number for `integer`, the currency's minor unit (none for JPY) — half away
from zero, as the display rounds, and percentages are stored without
floating-point noise.
