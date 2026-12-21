---
'@kraftwizard/forms-builder': patch
---

The README says what the designer does. Its props table lists every prop of `FormBuilderProps` — `licenseKey` and `paletteFilter` were missing — and a test now fails when the table and the props type differ. It no longer tells hosts to call `registerAllComponents()`, which the designer does itself (the root README said the same), and the root README says the designer keeps an autosaved draft in `localStorage`, under a `storageKey` per user and form.
