---
'@kraftwizard/forms-components': patch
---

Let screen readers hear the date or time a picker holds.

The Date, Time, Date & Time and Date Range triggers are buttons named by their
`<label for>`, which replaces a button's own text in its accessible name: a
screen reader announced "Due" and never the date shown on it, so the chosen
value could only be heard by reopening the picker. Each trigger is now named by
its label and its value together — "Due, 10 January 2026" — or its placeholder
while empty.
