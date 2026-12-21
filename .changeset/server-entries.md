---
'@kraftwizard/forms-core': minor
'@kraftwizard/forms-builder': minor
---

Server entries without `"use client"`: `@kraftwizard/forms-core/server` (schema checking, upgrading and walking, and the URL guards — no React) and `@kraftwizard/forms-builder/server` (`verifyLicense`) can be called from Next.js route handlers, Server Actions and Server Components, where every export of the main entries is a client reference. The docs no longer say PDF export runs in Next.js server code.
