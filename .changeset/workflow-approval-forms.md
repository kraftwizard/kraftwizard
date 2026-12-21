---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': minor
---

Approval decision forms: Request approval's `form` setting holds a form schema the approver answers with the decision. The wait record and `approval.requested` carry it for the host's inbox; `resumeWait` and `decide(tenantId, runId, decision, { by, comment, values })` check the answers (required fields, types, options, limits) and refuse ones that don't fit with `DecisionValuesError`; the answers become `{{<step>.values.<field>}}`. The editor has a decision form editor in the step's settings, and the run inspector asks for the answers before `onDecide(run, decision, values)`.
