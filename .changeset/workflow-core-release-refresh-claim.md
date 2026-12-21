---
'@kraftwizard/workflow-core': patch
---

A token refresh releases its claim when it's done, so the next refresh of that connection claims it at once instead of waiting 10 seconds. A refresh that waits takes the claim as soon as it's free. New optional `StorageAdapter.releaseClaim(key)`, implemented by both adapters and checked by the storage conformance suite; an adapter without it keeps the old behaviour.
