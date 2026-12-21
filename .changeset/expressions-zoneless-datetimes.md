---
'@kraftwizard/expressions': patch
---

A date-time without a zone, as a date-time field holds it (`2026-03-01T09:30`), is read as the clock time written. `new Date()` read it in the zone of whichever machine ran the expression, so a browser and a server worked out different days, times and weekdays from the same answer. `dateIn`, `timeIn`, `weekday` and `daysBetween` now read it as written (and ignore `timeZone` for it), and `addDays` and `addHours` move it on that clock and return it in its own shape (`2026-03-02T09:30`, seconds kept where it has them). `year()` of an instant is its year in UTC, as the other date functions read an instant by default, rather than the machine's local year, and `daysBetween()` without a zone reads an instant as itself.
