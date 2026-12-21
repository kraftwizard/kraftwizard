---
'@kraftwizard/forms-components': patch
---

The phone field and the floating panels (a select's or a date picker's list) render on a server without React 18's "useLayoutEffect does nothing on the server" warning, which a Next.js app logged for each such field on every page. Their layout effects run as an ordinary effect on the server, like the pattern, signature and embedded-form fields' already did, now through one shared hook.
