---
'@kraftwizard/forms-builder': patch
---

Packaging and API hygiene: four `@radix-ui/*` dependencies no file imported are removed; `DeviceView` and `InsertTarget`, which public types name, are exported; new fields copy their type's default props without `structuredClone` (missing from browsers the ES2020 target covers, and throwing on a function in default props); and download links are revoked after the download has started rather than at once.
