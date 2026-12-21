---
"@kraftwizard/workflow-core": minor
---

Tenancy.

- **Audit.** Each secret and connection a step reads is audited as `credential.used`, with the step and the secret's name or the connection's ID, never a value. `AuditAction` gains `credential.used`.
- **Token refresh.** An expired OAuth token is refreshed once across every process that needs it at the same time. The process that claims the refresh through `claimOnce` calls `refresh`; the others wait up to 10 seconds for the new token, then refresh themselves.
- **Tests.** Cross-tenant tests cover `decide`, `retry`, `skip`, `pause`, `resume`, `cancel` and `emit`.
