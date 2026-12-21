---
'@kraftwizard/workflow-core': patch
---

More of what hosts need:

- **Webhook adapters:** the new `@kraftwizard/workflow-core/webhooks` entry adapts Fetch (`fetchWebhook`, `fromFetchRequest`, `toFetchResponse`), Express (`expressWebhook`, `fromExpressRequest`, `sendExpress`) and Fastify (`fastifyWebhook`, `fromFastifyRequest`, `sendFastify`) to `createWebhookHandler`, by shape alone. A body a parser already turned into an object is answered 400 rather than re-serialised.
- **Manual start's input form:** `trigger.manual` takes a `form` in the decision form's shape; a run starts only with input that fits it, numbers as numbers, or `start()` throws the new `InputError` (`input.invalid`). Requires `startForms`; a form that can't be used is `trigger.form`.
- **Registered app events:** `registry.registerEvent({ type, label, payload })`, `registry.events()` and `registry.event(type)`. `runtime.emit()` refuses a payload that doesn't fit its registered schema with `InputError`.
- **Custom triggers:** a trigger manifest's new `event` names the app event it starts on; `emit()` starts every active workflow with that trigger, the payload as its output. Activations record the event as `activation.event`, which both reference adapters' `findEventListeners` match (a custom storage adapter should too; the storage conformance suite checks it).
- **HTTP request's error check:** `errorWhen` (`ok = false`, `error`, `status != "success"`) fails a 2xx whose body says it failed, with `http.bodyError`. Requires `httpErrorChecks`.
- **Typed output:** `StepManifest.outputFor(settings)` and `outputOf(registry, type, settings)`: Transform data's keys, a manual start's form fields and a registered event's payload are typed for autocomplete.
- **Switch by conditions:** `mode: "conditions"` with `rules: [{ label, logic?, conditions }]`, the first case that matches winning. Requires `switchConditions`; a new `cases` settings field type.
- **Pausing a workflow or tenant:** the `paused(tenantId, workflowId)` option holds runs before their next step and schedule ticks until it says no; `runtime.resumeHeld(tenantId, { workflowId? })` continues them. Resuming a run that was paused before it started now returns it to `queued`, so it starts with `run.started`.
- **Expired links:** a resume token carries when it expires, so a link used after its request expired gets `token.expired`, "This link expired on … UTC", rather than "already used, or never existed".
- **Limit events:** a `limit.reached` run event, with the limit's code, wherever a run reaches a limit.
- **Metrics:** `observe()` reports `kw.queue.tenant_due` per tenant beside `kw.queue.tenant_lag_ms`.
- **Retention per tenant:** `pruneRuns({ tenantId: [...], olderThan: (tenantId) => ms })`.
- **Connections:** `connectionUses(definition)` lists every step that uses a connection; `AUTH_SCHEMES` and `BUILT_IN_CONNECTIONS` describe API key, bearer, basic and OAuth 2 auth and each built-in connection type; `testConnection()` in `./steps` makes a type's test call, such as Slack's `auth.test`.
- `pollRecordTrigger` no longer migrates the definition itself (`startDetailed` does, with the runtime's registry), so `./steps` no longer bundles the step manifests: 15.7 kB to 7.7 kB.

**Migrating:**
- **Manual starts with a form:** this only applies to workflows that set the new `form`. A caller of `start()` catches `InputError` (`code: 'input.invalid'`) and shows its `issues`. `createWebhookHandler` answers it with 422. Replays, re-runs and error paths aren't checked.
- **Registered events:** once an event type is registered with a `payload` schema, `emit()` throws `InputError` for a payload that doesn't fit it. Register only the events whose payloads you produce, and fix or catch what's refused. Unregistered types are unchanged.
- **Resuming a run paused before it started:** it now goes back to `queued` and emits `run.started` when it starts. Before, it went to `running`. Code that waits for `running` after `resume()` waits for `run.started` instead.
- **Resume tokens:** they now end with `.<expiry>`. They're still opaque, so store and compare them whole.
