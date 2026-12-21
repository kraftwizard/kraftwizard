---
'@kraftwizard/forms-core': minor
---

Spanish and French move out of the main entry, which every page with a form loads, into `@kraftwizard/forms-core/locales`: 3.1 kB of the entry's 35.3 kB, which an English form never needed. The first form that asks for `es` or `fr` fetches them and shows English until they arrive, then switches, its messages on screen included; a development build warns once, naming the import. Import `@kraftwizard/forms-core/locales` once at startup to have them at the first paint and in server rendering. `@kraftwizard/forms-core/server/validate` registers them itself, so a server's messages are unchanged. A locale registered after a form opened (`registerLocale`) now reaches it too, through the context's new `localesVersion`.
