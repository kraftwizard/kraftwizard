---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': patch
---

Business calendars: a workflow's `settings.calendar` gives working days, hours and days off — or names a calendar the host keeps, looked up through the new `calendars` option — and Delay, Wait for event and Request approval (new `timeoutUnit`) count in `workingHours` or `workingDays`: a 2-working-day timeout started on Friday afternoon expires on Tuesday afternoon. `addTime()`, `calendarProblems()` and `ctx.addTime()` do the same sums for hosts and custom steps. Definitions that use it list `businessCalendars` in `requires`; a calendar that can't be used is `calendar.invalid`. The editor's workflow settings edit the working days, hours and days off.
