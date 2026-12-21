---
'@kraftwizard/workflow-builder': patch
---

The editor loads its Templates, Versions and Settings panels, its host dialogs (publish, import and export, test input, outcomes) and its shortcuts list when first opened, from chunks of their own, so first paint loads 6.8 kB less (gzipped). The ESM build now splits; the CommonJS build stays one file.
