---
'@kraftwizard/forms-core': patch
---

`safeImageSrc` no longer accepts `data:image/svg+xml` URLs: inert inside an `<img>`, an SVG data URL runs script when opened as a document, and the helper is exported as a general safe-image check. Raster data URLs and SVG files by address are still accepted.
