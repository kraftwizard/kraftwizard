# Reserved for later

Spec v0 reserves these so that adding them later changes no stored workflow. Until a runtime supports one, `validate()` reports it as `feature.unsupported` (or the code given), so a definition using it is refused before it runs rather than run wrongly.

| Feature | Reserved shape | Today |
|---|---|---|
| Parallel branches | Two or more connections from one output run their branches at the same time. | **Supported** (feature `parallelBranches`); inside a loop's body, `parallel.loop`. |
| Joins | Merge with `"mode": "all"` waits for every branch that started to arrive; `"first"` continues with the first. | **Supported** (feature `parallelBranches`). |
| Nested loops | A For each or Repeat inside another's body; the inner `item` and `index` shadow the outer ones. | `loop.nested`. |
| Approval rules | Extra `approval.request` settings (`rule`, `approvers`). | **Supported** (feature `approvalRules`, which also covers reminders and escalation). |
| Business calendars | A workflow `settings.calendar`. | **Supported** (feature `businessCalendars`). |
| Approval decision form | `approval.request` settings `form`. | **Supported** (feature `approvalForms`). |
| Error output on any step | A connection with `"port": "error"` from any step. | **Supported** (feature `errorOutputs`). |
| Custom code | A `code.run` step: author-written JavaScript run by the `./sandbox` entry in a separate process, in a WebAssembly interpreter with no host access. | **Supported** (feature `customCode`), only where the host registers it and turns it on per tenant. |
| Layout | `x`, `y` on each step, `layout` (notes and groups) and anything under `meta` are the editor's and the host's. The runtime ignores them and keeps them. | Supported. |
| Host metadata | `meta` on the workflow and on each step. | Supported. |

Port names, step-type prefixes and setting names used here won't be given another meaning.
