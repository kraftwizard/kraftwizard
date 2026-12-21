---
'@kraftwizard/forms-core': minor
---

`validateValues(schema, values, { timeZone })`, and the store's `timeZone` option, read `'today'` in date limits and conditions in the respondent's time zone. A server in UTC told someone in Auckland, where it was already the next day, that their own today was in the future. Without the option the machine's zone is used as before, which in a browser is the respondent's. An unknown zone makes `validateValues` answer `{ valid: false }`.
