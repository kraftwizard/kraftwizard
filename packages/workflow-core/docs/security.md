# Security

Start here if you are reviewing `@kraftwizard/workflow-core` and `@kraftwizard/workflow-builder`.

| Page | What it covers |
|---|---|
| [Threat model](threat-model.md) | What an attacker could try, what stops them, and the test that proves each |
| [Expression grammar](../spec/grammar.md) | Everything a template or condition may contain, generated from the interpreter's allowlist |
| [Fuzz and property tests](fuzzing.md) | What is fuzzed, how often, and every finding |
| [SECURITY.md](../SECURITY.md) | How to report a vulnerability, our response times, and the Cyber Resilience Act's 24-hour and 72-hour timelines |
| SBOM | `dist/sbom.cdx.json` in each published package: CycloneDX 1.5, production dependencies, written at build time |
| Dependency hygiene | `npm run deps:check -w @kraftwizard/workflow-core`: every package shipped with either workflow package is permissively licensed (on every pull request, in `src/dependencies.test.ts`); with `-- --audit`, none has a high or critical advisory (nightly) |
| [Postgres operations](postgres.md) | Tenant scoping in the reference adapters, retention, tenant export and deletion |

## The short version

- **No code from definitions.** No `eval`, `new Function`, string timers or `vm` in either package's source or bundles (`src/no-eval.test.ts` fails CI on them); Run code runs only in the `./sandbox` entry's own process; templates and conditions go through an allowlist interpreter. The editor works under a CSP without `'unsafe-eval'`.
- **Secrets** come from your credentials adapter only while a step runs and are redacted from everything saved. The editor shows secret names, never values. A template uses a secret only whole, as `{{secrets.NAME}}`: `validate()` refuses anything worked out from one (`secret.use`), since redaction can't find it.
- **Redaction isn't exfiltration control.** Anyone who may edit a workflow that reads a secret can send it out — in an HTTP step's URL, headers or body, an email, a message — to a server or inbox they control. Redaction keeps secrets out of logs and stored run data; it doesn't stop an author. Give secrets only to workflows whose editors may see them, and limit where steps can send (`allowedSteps`, `blockHost`).
- **Every call is tenant-scoped**, in the runtime and in every adapter, checked by the conformance suite.
- **Outbound requests** from HTTP and connector steps can't reach private or metadata addresses.
- **Webhooks** are HMAC-signed with a 300-second window, and requests that fail verification are rate-limited apart from good deliveries; a run's input never keeps the request's cookies, authorization, API-key, token or signature headers. **Approval links** are single-use, stored as hashes and expire.
- **`env` values** are shown in runs as they are, unless the host names them in `redactEnv`: those are redacted like secrets.
- **Email** recipients take one address per template value, and no header field can hold a line break, so a form answer can't add recipients or headers.
- **The MCP endpoint** refuses browser origins you haven't listed (403) and bodies that aren't `application/json` (415), against DNS rebinding and cross-site posts.
- **Limits** on steps, loop items, payloads, outputs, time and expressions, and **fair queuing** across tenants.
- **No telemetry**: neither package contacts KraftWizard.

## Verifying a release

1. Check the SBOM: `npm pack @kraftwizard/workflow-core && tar -xzf kraftwizard-workflow-core-*.tgz package/dist/sbom.cdx.json`.
2. Check provenance: `npm audit signatures`. **Not available yet** — provenance needs the public source repository, which comes before the first publish ([not done yet]).
3. Run the tests yourself: `npm test -w @kraftwizard/workflow-core -w @kraftwizard/workflow-builder`, and `npm run fuzz:nightly -w @kraftwizard/workflow-core`.

## Not done yet

- **Independent security review.** An outside engagement, booked before the first licence sale; its report will be linked here.
- **npm provenance.** Waiting for the public repository.

[not done yet]: #not-done-yet
