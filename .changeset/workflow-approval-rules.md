---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': patch
---

Approval rules: Request approval takes more `approvers` and a `rule` — any one approver, every approver, or a number of them (`required`) — with a token per approver, an `approval.voted` event for each vote until the votes settle it, and every vote in the output's `votes`. `remindEvery` sends the approvers who haven't decided new tokens in `approval.reminded`; `escalateAfter` and `escalateTo` hand the request to someone who can then decide alone (`approval.escalated`). New job kinds `remind` and `escalate`. Definitions that use them list `approvalRules` in `requires`; asking for more approvals than there are approvers is `approval.rule`. The run inspector shows the votes so far, and the timeline the new events.
