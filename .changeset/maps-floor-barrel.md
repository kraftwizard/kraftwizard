---
'@kraftwizard/forms-components': patch
---

The optional `@react-google-maps/api` peer now asks for `^2.20.4`, the first release that supports React 19 (`^2.19` let npm pick one that refuses to install next to React 19), and the map field is no longer re-exported from the internal fields barrel, so it cannot leak into the main entry.
