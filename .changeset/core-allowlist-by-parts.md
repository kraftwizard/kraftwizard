---
'@kraftwizard/forms-core': patch
---

An allowlist entry written as a URL (`allowedApiHosts`, `setAllowedApiHosts`, and the hosts `optionsUrl` and `formUrl` may load from) is compared by its parts: the origin exactly, then the path at a `/`. Compared as text, `https://api.example.com` admitted `https://api.example.com.evil.net` and `https://api.example.com@evil.net`, and `https://api.example.com/forms` admitted `/forms-admin`. A hostname entry now matches without regard to case.
