# @kraftwizard/workflow-core

The KraftWizard workflow format and the runtime that runs it: definitions,
validation and migrations, the 31 built-in steps, and a durable,
step-at-a-time runtime over adapters you choose. MIT licensed — use it
commercially, with no key.

```bash
npm install @kraftwizard/workflow-core
```

> **Status: preview (spec v0).** The format may still change before 1.0;
> `migrate()` will carry every definition saved today forward.

| Entry point | What it holds | Where it runs |
|---|---|---|
| `@kraftwizard/workflow-core` | Format, `validate()`, `migrate()`, step manifests, the runtime, memory adapters, webhooks | Anywhere (the editor imports the format from it) |
| `@kraftwizard/workflow-core/runtime` | `createRuntime` and the in-memory adapters alone, so an editor can load the engine lazily, on its first test run (the main entry exports them too) | Anywhere |
| `@kraftwizard/workflow-core/ops` | Alerts, log streaming, insights, comparing runs, secret managers and an audit log, on the host's own data | Server |
| `@kraftwizard/workflow-core/partners` | More than one connector partner: routing by connection, a partner over HTTP, and the partner conformance suite | Server |
| `@kraftwizard/workflow-core/sandbox` | The Run code step behind a real isolation boundary: a separate process running a WebAssembly interpreter with no host access. Needs Node 22.13 or later and the optional QuickJS peers | Server |
| `@kraftwizard/workflow-core/mcp` | The Model Context Protocol: workflows as tools for AI agents, and the Call MCP tool step's handler | Server |
| `@kraftwizard/workflow-core/git` | Definitions in Git: stable JSON files, pushed and pulled through a `GitAdapter` you implement | Server |
| `@kraftwizard/workflow-core/steps` | Handlers for steps that call outside services: HTTP, email, Slack, AI, CRM, sheets, tasks | Server only |
| `@kraftwizard/workflow-core/postgres` | Reference storage and queue adapters on Postgres (`pg` peer) | Server only |
| `@kraftwizard/workflow-core/testing` | A fake clock, a test runtime and the adapter conformance suite | Tests |
| `@kraftwizard/workflow-core/schema.json` | The definition format as JSON Schema | Anywhere |

## Check a workflow

```ts
import { migrate, validate } from '@kraftwizard/workflow-core';

const { definition, changes } = migrate(stored); // pure and idempotent
const { ok, issues } = validate(definition, { allowedSteps: ['Triggers', 'Logic', 'email.send'] });
// issues: [{ code: 'ref.order', level: 'error', nodeId: 'notify', field: 'message', path: '/nodes/3/settings/message', message: '…' }]
console.log(changes, ok, issues);
```

`validate()` never throws, migrates first, and reports every problem with a
stable `code`. A host — or a host's LLM generating workflows — can feed the
issues back until the definition is valid. The format is also published as
JSON Schema (`@kraftwizard/workflow-core/schema.json`).

### Conditions

Condition, Filter and Switch compare with `eq`, `neq`, `gt`, `gte`, `lt`,
`lte`, `contains`, `notContains`, `startsWith`, `endsWith`, `empty` and
`notEmpty`. Two sides that both look like numbers compare as numbers;
otherwise as text.

`empty` reads a value as forms do: nothing, text of only spaces, a list of
only blank values (`["  "]`, `["", null]`) or a record with no keys. A list
holding a record isn't empty, even a blank row, so a repeater showing its
starter row has an entry. `false` and `0` are values.

## Run workflows

The runtime runs one step at a time and saves the run after every step, so a
run survives restarts and a waiting run (a delay, an approval, an event) holds
no worker. It talks to the world through four adapters: storage, queue,
credentials and step handlers.

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';

const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue() });

const run = await runtime.start(definition, { email: 'ada@example.com' }, { tenantId: 'acme', idempotencyKey: 'form-submission-42' });
await runtime.drain(); // run due jobs now; in production use runtime.work()

const done = await runtime.get('acme', run.id);
console.log(done?.status, done?.steps);
```

In production, start workers and let them pull jobs:

```ts
import { createRuntime } from '@kraftwizard/workflow-core';
import { builtInHandlers } from '@kraftwizard/workflow-core/steps';
import { migrate as migrateDatabase, postgresQueue, postgresStorage } from '@kraftwizard/workflow-core/postgres';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await migrateDatabase(pool);

const runtime = createRuntime({
  storage: postgresStorage(pool),
  queue: postgresQueue(pool),
  credentials, // your secrets and app connections, per tenant
  handlers: builtInHandlers({ mail }), // HTTP, Slack, AI; email with your transport
  tenantConcurrency: 5, // fair queuing: no tenant takes every worker
  dontStore: ['form.phone'], // personal data kept only as a hash once a run ends
});

const workers = runtime.work({ concurrency: 10 });
process.on('SIGTERM', () => void workers.stop());
```

What the runtime does for you:

- **Retries** with backoff, jitter and `Retry-After`; steps throw `RetryableError` or `FatalError` to choose.
- **Exactly-once resumes**: approvals and waits resume once, through single-use tokens stored as hashes.
- **Idempotency keys** on starts and on every step attempt (`<runId>:<stepId>`), so a handler can make outside calls safely.
- **Limits** per tenant: steps per run, run time, payload and output sizes, items in a For each (`DEFAULT_LIMITS`).
- **Secrets redacted by construction** from runs, events, logs and errors; tenants kept apart in every adapter call.
- **Schedules** in time zones with a missed-run policy, **app events**, **signed webhooks**, an **error path**.
- **Run history**: `get`, `list`, `events`, and `cancel`, `pause`, `resume`, `retry`, `replay`, `resumeWait`.

## Your own steps

A step is a manifest (what the editor shows and validates) and a handler (what
the runtime does):

```ts
import { createRuntime, createStepRegistry, MemoryQueue, MemoryStorage, FatalError, type StepManifest } from '@kraftwizard/workflow-core';

const createInvoice: StepManifest = {
  type: 'billing.createInvoice',
  version: 1,
  label: 'Create invoice',
  group: 'Actions',
  icon: 'file',
  description: 'Creates a draft invoice in Billing.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [
    { id: 'customer', name: 'customer', type: 'text', props: { label: 'Customer ID', required: true }, template: true },
    { id: 'amount', name: 'amount', type: 'number', props: { label: 'Amount', required: true } },
  ],
  output: { type: 'object', properties: { invoiceId: { type: 'string' } } },
};

const registry = createStepRegistry([createInvoice]);
const runtime = createRuntime({
  storage: new MemoryStorage(),
  queue: new MemoryQueue(),
  registry,
  handlers: {
    'billing.createInvoice': async (ctx) => {
      if (Number(ctx.settings.amount) <= 0) throw new FatalError('The amount must be positive');
      const invoice = await billing.create({ customer: String(ctx.settings.customer), amount: Number(ctx.settings.amount), idempotencyKey: ctx.idempotencyKey });
      return { output: { invoiceId: invoice.id } };
    },
  },
});
console.log(runtime.registry.get('billing.createInvoice')?.label);
```

Pass the same `registry` to the editor and your step appears in its library,
with its settings drawn by the forms renderer and dry runs using sample output
built from `output`.

## Webhooks

```ts
import { createWebhookHandler } from '@kraftwizard/workflow-core';

const handle = createWebhookHandler({ runtime, storage, credentials });

// In your HTTP framework: pass the raw body, exactly as received.
const response = await handle({ tenantId: 'acme', workflowId: 'wf_leads', method: 'POST', headers: request.headers, body: await request.text() });
console.log(response.status, response.body.runId);
```

Signatures follow Standard Webhooks (HMAC-SHA256 over id, timestamp and body),
with a secret per workflow from your credentials adapter and a rotation window.
`runtime.webhooks()` is the same handler on the runtime's own storage,
credentials and clock, so you needn't build a second set of adapters for it:
`const handle = runtime.webhooks();`.

`@kraftwizard/workflow-core/webhooks` adapts Fetch, Express and Fastify to
`handle()`, by shape alone — none of them is a dependency:

```ts
import express from 'express';
import Fastify, { type FastifyRequest } from 'fastify';
import { createWebhookHandler } from '@kraftwizard/workflow-core';
import { expressWebhook, fastifyWebhook, fetchWebhook } from '@kraftwizard/workflow-core/webhooks';

const handle = createWebhookHandler({ runtime, storage, credentials });

// Next.js, Hono, Bun, Deno, Workers: a Request in, a Response out.
export const POST = fetchWebhook(handle, (req) => ({ tenantId: 'acme', workflowId: new URL(req.url).searchParams.get('workflow') ?? '' }));

// Express: the raw body, so the signature can be checked.
const app = express();
app.post('/hooks/:tenant/:workflow', express.raw({ type: '*/*' }), expressWebhook(handle, (req: express.Request) => ({ tenantId: req.params.tenant, workflowId: req.params.workflow })));

// Fastify: keep bodies as strings for this route (or use fastify-raw-body).
const fastify = Fastify();
fastify.addContentTypeParser('*', { parseAs: 'string' }, (_req, body, done) => done(null, body));
fastify.post('/hooks/:tenant/:workflow', fastifyWebhook(handle, (req: FastifyRequest<{ Params: { tenant: string; workflow: string } }>) => ({ tenantId: req.params.tenant, workflowId: req.params.workflow })));
```

A body a parser already turned into an object is answered 400 rather than
re-serialised, since its signature was over bytes that are gone.
`fromFetchRequest`, `fromExpressRequest` and `fromFastifyRequest` (with
`toFetchResponse`, `sendExpress` and `sendFastify`) are the halves, for a
framework that routes its own way.

## Email received

Inbound mail is your infrastructure: your mail service (SES, Postmark,
Mailgun…) parses each message and routes it to a workflow, then hands it over.

```ts
import { createEmailHandler } from '@kraftwizard/workflow-core';

const receive = createEmailHandler({ runtime, storage });

// In your inbound-mail webhook, once per parsed message:
const result = await receive({
  tenantId: 'acme',
  workflowId: 'wf_invoices',
  messageId: '<m1@sender.example>',
  from: 'Ada <ada@sender.example>',
  to: ['invoices@in.example.com'],
  subject: 'Invoice 42',
  text: 'Attached.',
  attachments: [{ name: 'inv-42.pdf', size: 1200, contentType: 'application/pdf', ref: 'your-blob-id' }],
});
console.log(result.status); // 'started', 'duplicate' or 'ignored'
```

The workflow must be active and start on `trigger.email`; the mail must be
sent to the trigger's address (To or Cc, any case) and, if the trigger names
words, have them in its subject — otherwise nothing starts and `reason` says
why. A repeated `messageId` starts nothing new. Store attachments yourself and
pass a reference: the run keeps their name, size, type and `ref` only.

## Testing

```ts
import { createTestRuntime, describeStorageConformance } from '@kraftwizard/workflow-core/testing';
import { describe, expect, it } from 'vitest';

it('routes a lead', async () => {
  const h = createTestRuntime();
  const run = await h.runtime.start(definition, { company: 'Acme' }, { tenantId: 't1' });
  await h.settle(); // runs every job, moving the fake clock past delays
  expect((await h.runtime.get('t1', run.id))?.status).toBe('succeeded');
});

// Your own adapter must pass the same suite as the built-in ones.
describeStorageConformance('MyStorage', (clock) => new MyStorage(clock), { describe, it, expect: expect as never });
```

## The spec

- [The definition](spec/format.md) — workflow, steps, connections, IDs and validation codes
- [Templates and expressions](spec/expressions.md) — `{{ }}`, pipes and what a step can read
- [Built-in steps](spec/steps.md) — every step's settings and output
- [Runs](spec/runs.md) — states, the run record, suspend and resume, events, personal data
- [Reserved for later](spec/reserved.md)

Guides: [workflow versions](docs/workflow-versions.md) — compare, warn about runs in flight, move waiting runs, re-run on the current version, promote between environments, keep definitions in Git. [Operations](docs/operations.md) — alerts, log streaming, insights, comparing runs, secret managers, the audit log.

## License

MIT
