# Threat model

What an attacker could try against a product that embeds `@kraftwizard/workflow-builder` and runs workflows with `@kraftwizard/workflow-core`, what stops them, and where the proof is. Reviewed for every major release, and whenever a step, trigger or adapter contract changes.

## What we protect

- **Tenants' data**: trigger payloads, step outputs, variables, run history.
- **Secrets**: API keys, OAuth tokens and webhook secrets that the host's credentials adapter hands to a step.
- **The host's network**: services reachable from the machine that runs the workers.
- **Integrity of runs**: a run does what its published version says, once, for the tenant that started it.
- **Availability**: one tenant or one workflow can't stop everyone else's runs.

## Who might attack

| Actor | Can do |
|---|---|
| A tenant's editor user | Write any definition the editor or the API accepts: templates, conditions, URLs, loops. |
| An outside caller | Send requests to webhook endpoints, open approval links, submit forms that trigger workflows. |
| Another tenant | Everything a tenant's editor can, aimed at someone else's data. |
| A compromised dependency | Code that runs inside the editor or the runtime. |

Out of scope, because they belong to the host: the host's authentication and authorisation, its credentials store, its logs and metrics pipeline, its database access controls, and anyone with access to the host's servers.

## Trust boundaries

1. **Definition → runtime.** A definition is data written by a tenant. It is never code — except the Run code step's text, which runs only inside the sandbox (boundary 6).
2. **Run → outside world.** HTTP, email, Slack, AI and connector steps send data out and bring responses in.
3. **Internet → webhook endpoint and approval links.**
4. **Tenant → tenant**, inside one runtime and one database.
5. **Editor ↔ host page.** The editor runs in the host's page, next to the host's own code and data.
6. **Author's code → host**. The Run code step's JavaScript, where a host turns it on.

## Threats

### 1. Expression and template injection

*An editor user writes a template or condition that runs code, reads the runtime's globals, or pollutes prototypes* (n8n's `with` bypass and the `constructor.constructor` escape are the known patterns).

- Every `{{ }}` and condition goes through jsep and an **allowlist interpreter**: only the syntax, operators and functions listed in the [grammar](../spec/grammar.md) evaluate; method calls, `this`, `new`, assignment, function literals and `with` are refused; `__proto__`, `constructor` and `prototype` are refused as names and properties; inherited methods are never handed out.
- There is no `eval`, `new Function` or `vm` anywhere in either package or the interpreter: ESLint fails the build on them, and the smoke app runs the editor under a Content-Security-Policy without `'unsafe-eval'`.
- The Run code step is not an expression: it is outside this interpreter and runs only behind the sandbox (threat 11).
- **Proof:** `src/fuzz.test.ts` — random expressions and a corpus of known escapes never reach a dangerous value or touch a prototype ([fuzz results](fuzzing.md)); `packages/expressions/src/grammar.test.ts`.

### 2. Output injection into what a step sends

*A form answer like `"}, "admin": true, "x": {"` or `<script>` changes the JSON body, the HTML email or the URL a step builds.*

- Steps render templates with an encoder for where the value lands: JSON-encoded in JSON bodies, HTML-escaped in HTML email, percent-encoded in URLs. A value can't add fields or markup.
- **Email headers.** In `to`, `cc`, `bcc` and `replyTo`, each value a template puts in must be exactly one address (`a@x.io` or `Name <a@x.io>`): a list, or a comma, semicolon, line break or other control character in a value, fails the step with `email.address` before anything is sent, so `{{form.email}}` can't add recipients. The setting itself may still list several, one value each. Every written address is checked the same way, and `replyTo` is one address. The subject and the sender's name have every line break and control character (CR, LF, U+0085, U+2028, U+2029) replaced with a space, so no value can start a new header.
- **Proof:** the HTTP and email step tests in `src/steps-external/steps.test.ts`; `src/steps-external/email.test.ts` (a value smuggling a second recipient or a `Bcc:` header is refused and nothing is sent).

### 3. Server-side request forgery

*An HTTP step aims at `http://169.254.169.254/`, `localhost`, the host's internal services, or a public URL that redirects to one.*

- The outbound guard refuses private, loopback, link-local (including cloud metadata addresses), unique-local, site-local, NAT64 (`64:ff9b::/96`, `64:ff9b:1::/48`), 6to4 (`2002::/16`), Teredo and IPv4-compatible (`::/96`) and IPv4-mapped addresses; `localhost`, `*.localhost` and `*.internal`, with or without a trailing dot; and wildcard-DNS names such as `*.nip.io`, `*.sslip.io`, `*.xip.io`, `localtest.me` and `lvh.me`. It checks the literal host and every redirect.
- **Resolved and pinned by default.** Without a host `fetch`, every outbound call — the HTTP, Slack, AI and Call MCP tool steps, `httpPartner`, the log sinks and `vaultSecrets` — goes through Node's `http`/`https` with a lookup that resolves the name (Node's `dns.lookup`, or the host's `resolveHost`), refuses the connection if any address is private, and hands the socket only the addresses it checked. The address checked is the address connected to, so DNS rebinding has no window.
- A host that passes its own `fetch` takes over pinning: the guard still checks the URL, and `resolveHost`'s answer when given, before each call, but the connection is the host's (an egress proxy that refuses private ranges does it).
- A redirect to another origin — another host, scheme (https→http) or port — keeps only `accept`, `accept-language` and `user-agent` (and `content-type` when the body is kept), never `authorization`, API-key headers or cookies.
- Every response is read up to the tenant's `httpResponseBytes` (and the handler's `maxResponseBytes`), and fails with `limit.response` past it rather than buffering; `httpPartner` reads up to `maxResponseBytes` (10 MB), Vault up to 1 MB. Time is capped by the step's timeout.
- Hosts can allow their own internal APIs explicitly (`allowHost`, e.g. a Vault or log intake on their network) and refuse more (`blockHost`).
- **Proof:** the guard tests in `src/steps-external/steps.test.ts`, and `src/steps-external/outbound.test.ts` against a real server on 127.0.0.1 — a trailing-dot name, a name that resolves to loopback, and a public answer that re-resolves to 127.0.0.1 are refused at connect time for every outbound caller, and a 5 MB answer stops at the limit. The response-limit tests in `src/mcp/mcp.test.ts` and `src/partners/partners.test.ts`.

### 4. Secret leaks

*A secret ends up in a run record, an event, a log line, an error message, an export or the editor.*

- Secrets come from the host's credentials adapter only while a step runs. Every secret a step reads is recorded for that job and **redacted from the run, its events, log lines and error messages before anything is saved**; the list itself is never saved.
- `secrets.*` in a template resolves only at run time; the editor shows secret names, never values, and dry runs never resolve them.
- **A secret is used only whole, as text.** Redaction finds a secret's own text, so a value worked out from it — `substring(secrets.x, 1)`, `join(split(secrets.x, ""), " ")`, a pipe, an operator, a property or index, a comparison, a number field, or Run code reworking it — would be saved in the clear. `validate()` refuses every use of `secrets` but a bare `{{secrets.NAME}}` (`secret.use`), and refuses secrets in Run code and in Run workflow's input (the run it starts wouldn't know to redact them), so the runtime never runs such a definition.
- **Out of scope: an author sending a secret out.** Whoever may edit a workflow that reads a secret can send it to a server they control — in an HTTP request's URL, headers or body, an email or a message — or to a service that sends back a reworked copy (an AI step asked to spell it out). Redaction protects logs and stored run data; it doesn't stop exfiltration by an author. Treat permission to edit a workflow as permission to read the secrets it can use, and limit what steps and hosts it may reach (`allowedSteps`, `blockHost`).
- Approval tokens and webhook secrets are never stored in clear (below).
- **Host constants.** `{{env.NAME}}` values are the host's, and are shown in runs as they are. The values under the names the host lists in `redactEnv` — nested ones included — are redacted like secrets in every step's outputs, events, errors and logs. Keep credentials in the credentials adapter, not `env`, where you can.
- **Webhook credentials.** A webhook run's input keeps the request's headers but never `authorization`, `proxy-authorization`, `cookie`, `x-api-key`, `x-webhook-token`, the signature headers (`webhook-signature`, `x-hub-signature-256`, `stripe-signature`, `x-slack-signature` and others) or any header named for a token, secret, signature, password, key or session, so none is stored.
- Personal data a host marks "don't store" is replaced with a hash when the run finishes.
- **Proof:** the canary test in `src/runtime/runtime.test.ts` (a run using a known secret leaves no copy of it in storage or events); `src/runtime/sensitive.test.ts`; `src/runtime/secrets.test.ts` (every derived form is refused, and a workflow using one never runs, so nothing of it is saved); `src/runtime/env-redaction.test.ts`; `src/runtime/webhook-input.test.ts`.

### 5. Cross-tenant access

*Tenant B reads, resumes, cancels or deletes tenant A's runs.*

- Every storage call takes the tenant ID, and every run action does too; a run ID from another tenant is "not found". The runtime has no call that lists across tenants except the scheduler's due-schedule poll and the approval-token lookup, which takes a SHA-256 hash of a 192-bit random token.
- The editor talks only to its host; it has no network access of its own.
- `streamEvents` (log streaming) sends every tenant's events unless given `tenants` — a list or a function — so a sink owned by one tenant gets only that tenant's.
- **Proof:** the conformance suites (`describeStorageConformance`, `describeQueueConformance`) check tenant scoping for every adapter, the in-memory and Postgres ones included; "keeps tenants apart" in `src/runtime/runtime.test.ts`; tenant export and deletion in `src/runtime/tenant.test.ts`.

### 6. Forged or replayed webhooks

*Someone posts to a workflow's webhook to start runs with chosen data, or replays a captured delivery.*

- Webhooks are signed the Standard Webhooks way: HMAC-SHA256 over the delivery ID, timestamp and raw body, with a per-workflow secret from the credentials adapter, compared in constant time; a rotation keeps the previous secret valid for an overlap.
- Deliveries older or newer than 300 seconds are refused. The delivery ID is the run's idempotency key, so a replay within the dedupe window returns the first run instead of starting another.
- Payloads over 1 MB are refused with 413.
- **Bad signatures don't use up the tenant's limit.** Only a delivery that passes verification counts against the tenant's `webhook` limit. A request that fails first — a bad or missing signature or token, no active workflow at that address, the wrong method, too large a body — counts as `webhook.unverified`, and past that limit is answered 429 with `Retry-After`. A flood of forged requests is throttled without blocking signed deliveries. Each still costs a storage read and an HMAC before it is counted, so shed a raw flood at a gateway in front.
- A webhook set to answer with a step's output hands that output to whoever called — after the same checks, so with "Nothing" as verification, to anyone who knows the URL. The workflow's author chooses the step; a failure answers 500 with the error's code only, never its message, and the request waits 30 seconds at most.
- **Proof:** the webhook tests in `src/steps-external/steps.test.ts`, "respond to the caller" in `src/runtime/flow.test.ts`, the webhook property in `src/fuzz.test.ts` (any change to body, ID, timestamp or signature is refused), and the forged-request tests in `src/runtime/inbound.test.ts` (twenty forged requests are throttled and signed deliveries still start runs).

### 7. Approval-link abuse

*Someone guesses, reuses or forwards an approve/reject link.*

- Each wait gets a fresh 192-bit random token; only its SHA-256 hash is stored, and the token itself goes only to the host's `deliverApproval` hook (for the email), never into an event, a log or storage. Each token is bound to the approver it was sent to, and a decision made with it is recorded as theirs, whatever `by` the caller sends.
- A decision is applied with a compare-and-set on the run, so a token works **once**; it stops working when the wait ends for any reason, and after its deadline.
- The decision records who decided (`by`) in the run's events and an audit event. Links can be turned off per step so decisions go through the host's own UI and authentication.
- **Proof:** the waits tests in `src/runtime/runtime.test.ts` (exactly once, expired, used).

### 8. Denial of service through loops, payloads and fan-out

*A workflow loops forever, builds huge values, or one tenant floods the queue.*

- The graph can't have cycles (validation refuses them); a For each has a per-run item cap and a Repeat a pass cap; Run workflow steps nest at most five deep; every run has caps on steps executed, active time and total duration; expressions have depth, step, time and size budgets; trigger payloads, inline outputs and stored outputs have size caps; HTTP steps have timeouts and response caps (section 10.9 defaults, each with a typed error code).
- Requests from outside — webhooks, resume tokens, decisions and app events — can be limited per tenant before anything is queued, with a 429 and `Retry-After` (`inboundLimit`). Webhooks that fail verification are counted on their own, as `webhook.unverified` (section 6).
- The queue is fair across tenants, with per-tenant and per-workflow caps on concurrent work: in the [load test](postgres.md), a tenant with 100,000 queued jobs delayed another tenant's ten jobs by 60 jobs and under 5 ms, and dequeue time stayed flat from 1,000 to 100,000 queued jobs.
- **Proof:** "limits and data" in `src/runtime/runtime.test.ts`; `bench/load-test.mjs` and `bench/results/`.

### 9. The editor in the host's page

*A definition's text injects markup into the host page, or the editor's CSS breaks the host.*

- The editor renders definitions through React, which escapes text. The only raw HTML it inserts is its own static icon set, looked up by own property only.
- All its CSS is scoped to its root element.
- **Proof:** `src/ui/Icon.test.tsx`, the stylesheet scoping test in the builder, and the smoke app.

### 10. Supply chain

*A dependency is compromised.*

- Few runtime dependencies: `workflow-core` depends on `@kraftwizard/expressions` (this repository's), which depends on `jsep`; the default outbound fetch uses Node's own `http`, `https` and `dns`; `pg` is an optional peer for the Postgres adapter, and `quickjs-emscripten-core` and `@jitl/quickjs-wasmfile-release-sync` (MIT, pinned to exact versions) are optional peers for the sandbox only — a host that doesn't run custom code never installs them ([THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)). The builder adds React Flow and the forms renderer.
- Every release ships a CycloneDX SBOM (`dist/sbom.cdx.json`), and neither package phones home (the smoke app fails on any request leaving the page's origin).
- npm provenance needs the public source repository and isn't published yet.

### 11. Author-written code escaping the sandbox

*A workflow author — or someone who stole their account — writes Run code that reads the host's files, environment or secrets, calls out to the network, attacks other tenants, or exhausts the host.*

The step exists only where the host registers `CODE_STEP`, runs `./sandbox`, and turns custom code on for the tenant (`enabledFor`); it is off for everyone by default, and a definition with it requires `customCode`, so a runtime without it refuses the definition. Where it runs, each run crosses two boundaries:

- **A WebAssembly interpreter (the boundary).** The code runs in QuickJS compiled to WebAssembly, in its own linear memory. The host gives it no function at all: the guest's globals are exactly the ECMAScript built-ins — no `fetch`, `require`, `process`, files, timers, `import`, environment or host objects. The code and its input arrive as strings and the result leaves as JSON text; nothing else crosses. A memory limit, a stack limit and an interrupt at the deadline bound it; a returned promise is settled inside the interpreter under the same deadline, and any interrupt — in a promise executor, a job or a `try` — ends as a timeout, never a result. A memory-safety bug in QuickJS stays inside the WebAssembly memory; escaping it needs a bug in V8's WebAssembly engine.
- **A separate process (defence in depth).** Each run is a new Node process with an empty environment, Node's permission model (`--permission`: no file writes, child processes, workers or native add-ons; reads only of the runner and the interpreter's packages), `--disallow-code-generation-from-strings`, a heap cap, and a kill at the wall-clock limit. A crash, a runaway recursion or a memory bomb ends that process, not the host's. The permission model is not a security boundary against code that has already escaped the WebAssembly engine, and it doesn't block the network — the guest has no way to reach the network because the interpreter has none.
- **Limits:** time (the step's, at most 30 s; the host's ceiling), memory (default 32 MB), input and result size (1 MB), code size (256 KB), and runs at once (4 by default); a refused or failed run fails the step and isn't retried.
- **Not covered:** a V8 WebAssembly escape followed by local privilege use. A host that runs code from untrusted tenants should also run its workers in a container or VM of their own (gVisor, Firecracker or similar).
- **Proof:** `src/sandbox/sandbox.test.ts` — the guest's globals are an exact allowlist of ECMAScript built-ins; known escape routes (`constructor` chains, `Function("return this")`, `Proxy`, `Reflect`, `Error.prepareStackTrace`, dynamic `import()`) reach nothing; an endless loop is stopped at the deadline and a memory bomb at the cap with the host's memory unmoved; deep recursion and huge results fail cleanly; prototype changes stay in the guest; and a fast-check fuzz of random code and inputs always settles without harming the host. The smoke test runs the packed sandbox from a scratch install.

### 12. A web page driving the MCP endpoint

*A page the person visits posts to the host's MCP endpoint — directly, or after rebinding its own name to the endpoint's address — and calls a tenant's workflows with the person's cookies or from inside their network.*

- `createMcpServer`'s `fetch` checks `Origin` on every request, as the MCP Streamable HTTP transport requires: an origin not in `allowedOrigins` gets 403 before the body is read; none is allowed by default, the endpoint's own origin included, since a rebound page has the endpoint's host. A request without `Origin` — from a server, not a browser — is answered; browsers always send `Origin` on a POST.
- A POST that isn't `application/json` gets 415, so a form or `text/plain` post — which a browser sends without a CORS preflight — never reaches a tool.
- Authentication is still the host's: these checks keep browsers out, not other servers.
- **Proof:** `src/mcp/transport.test.ts`.

## Known gaps

- **Independent security review:** not done. It is an outside engagement, booked before the first licence sale.
- **npm provenance:** blocked until the `sdk/` repository is public.
- **DNS rebinding** is covered by the default fetch; a host that passes its own `fetch` must pin connections itself.
- **The licence check is not a security control.** It runs in the customer's browser and can be patched out; the licence agreement is what binds.
