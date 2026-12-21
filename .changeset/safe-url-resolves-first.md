---
'@kraftwizard/forms-core': patch
---

Stop backslash URLs slipping past `safeUrl` and the `callApi` allowlist.

`safeUrl` returned any URL without a scheme as a relative path before checking
anything else. Browsers read `\` as `/` in http(s) URLs, so `\\evil.example`,
`/\evil.example` and `\/evil.example` all resolve to https://evil.example/
while looking like paths. Once a host had allowlisted one domain for
`callApi`, a hostile or compromised schema could post every value a user
typed — passwords included — to any origin, as a CORS "simple" request with
no preflight; the same spellings made `navigate` an open redirect.

Every URL is now resolved against the page as the browser will resolve it, and
the scheme and host checks read the result. A URL containing a backslash is
refused outright. With a host list, a relative URL must resolve to a listed
host too, so `callApi` can reach the page's own origin only when that host is
listed. Relative links with no host list behave as before.
