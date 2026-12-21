---
'@kraftwizard/forms-components': minor
'@kraftwizard/forms-builder': minor
---

`@kraftwizard/forms-core` is now a peer dependency of the components and the designer, not a dependency of each. An app that renders forms and embeds the designer gets one copy of the form engine, so the field types it registers, its expression evaluator and its schemas are the ones the components and the designer use, and the engine downloads once. Install it beside them: `npm install @kraftwizard/forms-core @kraftwizard/forms-components @kraftwizard/forms-builder`. npm 7 and later and pnpm 8 and later install a missing peer for you; Yarn asks you to add it. The forms packages now release as one fixed version, so their peer ranges always match.
