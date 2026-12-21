---
'@kraftwizard/forms-components': patch
---

The map field keeps the user's pan (a new centre object each render re-centred it), saves a picked point at once and ignores a geocoder answer for an earlier pick that arrives late, and is a labelled group that carries its error and helper text like every other field.
