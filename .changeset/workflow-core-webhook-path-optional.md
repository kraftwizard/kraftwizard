---
'@kraftwizard/workflow-core': patch
'@kraftwizard/workflow-builder': patch
---

The webhook trigger's `path` is optional. The runtime never read it; a host that gives each workflow its own address, such as `/hooks/<workspace>/<workflow>`, leaves it empty. The editor's help says so in every language.
