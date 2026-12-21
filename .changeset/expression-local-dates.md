---
'@kraftwizard/expressions': minor
---

Dates in expressions are read in local time, as the form stores them. `year('2024-01-01')` was 2023 west of UTC, because `YYYY-MM-DD` was read as UTC midnight; `daysBetween` mixed UTC dates with local date-times. New `today()` gives the local date as `YYYY-MM-DD`. The date tests now also run in Kolkata and New York (`npm run test:tz`).
