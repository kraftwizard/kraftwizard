---
'@kraftwizard/workflow-core': patch
'@kraftwizard/workflow-builder': patch
---

The outbound guard, for hosts:

- **`pinnedFetch(guard)`** is exported from `./steps`. A host that passes its own `fetch`, to route some hosts to fakes for example, keeps the default's DNS pinning by handing every other request to it.
- **`httpsOnly`** refuses `http:` URLs, a redirect's included, with `http.insecure`, except to hosts `allowHost` lets through. The editor shows the new code in every language.
