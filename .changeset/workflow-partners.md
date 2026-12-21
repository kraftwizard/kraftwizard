---
'@kraftwizard/workflow-core': minor
---

More than one connector partner, in a new entry, `@kraftwizard/workflow-core/partners`: `routedPartner()` sends each CRM, spreadsheet, task and Record changed call to the partner holding the step's connection, so tenants can use different partners and moving one changes no stored workflow; `httpPartner()` is a partner over a small documented HTTP contract, with the request guard, retries and idempotency keys; `describePartnerConformance()` is the behaviour every partner adapter must have. No vendor SDK is bundled.
