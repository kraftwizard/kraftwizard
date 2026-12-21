---
'@kraftwizard/forms-components': patch
---

A menu's link items are left to the browser: they no longer also set the location, which navigated twice and, on a Ctrl- or Cmd-click meant for a new tab, took the current tab away from a half-filled form. A client-side router can intercept them.
