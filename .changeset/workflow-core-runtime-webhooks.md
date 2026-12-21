---
'@kraftwizard/workflow-core': patch
---

`runtime.webhooks(options?)` is a webhook handler on the runtime's own storage, credentials and clock, so a host needn't build a second set of adapters to answer its webhooks. It takes `createWebhookHandler`'s options without `runtime` and `storage`.
