---
'@kraftwizard/workflow-core': patch
---

Partner steps' pickers have choices. `PartnerAdapter` gains an optional `list({ tenantId, connectionId, list, pipeline?, query? })` for `crm.pipelines`, `crm.stages`, `sheets.files` and `sources`, and `partnerOptions(partner, { tenantId, source, connection, settings })` answers the editor's `partner.*` data sources from it. `FakePartner` lists configurable fakes (`lists`), `routedPartner` routes the call, `httpPartner` POSTs `/lists`, and the partner conformance suite checks a partner that lists. New types `PartnerList` and `PartnerOption`.
