---
'@kraftwizard/forms-core': minor
---

A rule naming a validator that is not registered now fails with "This field could not be checked" and logs the missing name once, instead of passing silently. A rule of an unknown type still checks nothing, and is now logged once.
