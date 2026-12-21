---
'@kraftwizard/forms-components': patch
---

Editing a date-time's time no longer resets it to 00:00: while a part of the time is blank the browser reports an empty value, which was saved and snapped every part back.
