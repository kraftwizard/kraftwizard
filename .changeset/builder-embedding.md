---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-builder': patch
---

Embedding the designer: the `theme` prop now works and sets the designer's own `data-kwfb-theme` attribute — light mode no longer follows any `[data-theme="light"]` ancestor such as the one next-themes or daisyUI put on `<html>` (pass `theme="light"` instead). New `logo` (or `null`) and `helpUrl` props replace the fixed KraftWizard mark and the `/docs` link, which pointed at the host's own site. The `storeLocal` and `loadLocal` actions keep to a `kraftwizard:` namespace, so a schema can no longer read or overwrite the host origin's other storage keys (values stored earlier under bare keys are not read).
