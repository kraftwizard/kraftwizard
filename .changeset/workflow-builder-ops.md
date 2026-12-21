---
'@kraftwizard/workflow-builder': minor
---

A new entry, `@kraftwizard/workflow-builder/ops`, with screens for operating workflows, kept out of the editor's load: `<RunCompare>` shows two runs side by side with where their paths split; `<AlertRules>` edits alert rules and channels; `<WorkflowInsights>` charts success rates, durations and volumes; `<AuditLog>` filters, pages and exports audit events as CSV or JSON; and `<RoleManager>` assigns roles and edits what each role may do, refusing a change that would leave nobody able to publish. Each screen carries only its own strings (English and Spanish), takes `messages` overrides, and reads its data from the host's callbacks. `makeTranslate` is now built on a small `translateWith()` helper; its behaviour is unchanged.
