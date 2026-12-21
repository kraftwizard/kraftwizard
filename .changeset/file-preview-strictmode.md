---
'@kraftwizard/forms-components': patch
---

File previews no longer break under React StrictMode: their object URLs are made and revoked in one effect, so the development-only extra cleanup no longer revokes an address a preview still shows.
