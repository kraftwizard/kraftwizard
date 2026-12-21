# Quick start

From `npm install` to a form-triggered workflow running in your backend: first
in memory, then on Postgres with workers. It takes about ten minutes.

You need Node 22 or later, and for the last part a Postgres database (the
adapters are tested on Postgres 16).

## 1. Install

```bash
mkdir kw-quick-start && cd kw-quick-start
npm init -y && npm pkg set type=module
npm install @kraftwizard/workflow-core
npm install -D tsx
```

`tsx` only runs the TypeScript files below; use any runner you like.

## 2. A first workflow

A workflow is JSON. This one starts when the sign-up form is submitted, tells
sales about teams of 50 or more, and welcomes everyone. Save it as
`welcome.json`:

```json
{
  "id": "wf_welcome",
  "schemaVersion": 1,
  "version": 1,
  "name": "Welcome new sign-ups",
  "nodes": [
    { "id": "form", "type": "trigger.form", "name": "Sign-up form", "settings": { "form": "signup" } },
    {
      "id": "big",
      "type": "logic.if",
      "name": "50 or more people?",
      "settings": { "logic": "all", "conditions": [{ "left": "{{form.teamSize}}", "op": "gte", "right": "50" }] }
    },
    {
      "id": "tellSales",
      "type": "email.send",
      "name": "Tell sales",
      "settings": {
        "to": "sales@example.com",
        "subject": "Large sign-up: {{form.company}}",
        "body": "{{form.name}} from {{form.company}} ({{form.teamSize}} people) just signed up."
      }
    },
    {
      "id": "welcome",
      "type": "email.send",
      "name": "Welcome email",
      "settings": {
        "to": "{{form.email}}",
        "subject": "Welcome, {{form.name | first}}",
        "body": "Hi {{form.name | first}},\n\nThanks for signing up."
      }
    }
  ],
  "edges": [
    { "id": "e1", "from": "form", "to": "big" },
    { "id": "e2", "from": "big", "to": "tellSales", "port": "true" },
    { "id": "e3", "from": "big", "to": "welcome", "port": "false" },
    { "id": "e4", "from": "tellSales", "to": "welcome" }
  ]
}
```

- Each step's `id` names its output: the form trigger's output is the
  submission, so `{{form.email}}` is the email answer.
- `logic.if` has two outputs, `true` and `false`; each connection says which
  one it leaves from with `port`.
- Steps and their settings are in [the built-in steps](../spec/steps.md);
  the format is in [the definition](../spec/format.md).

## 3. Validate it

`validate.ts`:

```ts
import { readFileSync } from 'node:fs';
import { validate } from '@kraftwizard/workflow-core';

const definition = JSON.parse(readFileSync('welcome.json', 'utf8'));
const { ok, issues } = validate(definition);
console.log(ok ? 'Valid' : issues);
```

```bash
npx tsx validate.ts   # Valid
```

Change `{{form.teamSize}}` in the condition to `{{from.teamSize}}` and run it
again:

```text
[
  {
    code: 'ref.unknown',
    level: 'error',
    message: 'Uses {{from…}}, which isn’t a step or a namespace',
    nodeId: 'big',
    field: 'conditions',
    path: '/nodes/1/settings/conditions'
  }
]
```

Every issue has a stable `code` ([the codes](../spec/format.md#validation)).
The runtime refuses to start a workflow with errors, so validate when you save.
Put it back before going on.

## 4. Run it in memory

The runtime needs a storage and a queue; the memory ones are fine for trying
things out. Email goes through a transport you provide — this one prints.

`run.ts`:

```ts
import { readFileSync } from 'node:fs';
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';
import { builtInHandlers, type MailTransport } from '@kraftwizard/workflow-core/steps';

const definition = JSON.parse(readFileSync('welcome.json', 'utf8'));

const mail: MailTransport = {
  async send(message) {
    console.log(`To ${message.to.join(', ')}: ${message.subject}\n${message.text}\n`);
    return { messageId: `local-${message.idempotencyKey}` };
  },
};

const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue(), handlers: builtInHandlers({ mail }) });

// Call this from your form's submit handler. The idempotency key makes a repeated submission start nothing new.
const submission = { name: 'Ada Lovelace', email: 'ada@example.com', company: 'Acme Labs', teamSize: 120 };
const run = await runtime.start(definition, submission, { tenantId: 'acme', idempotencyKey: 'submission-1' });

await runtime.drain(); // runs every due job now
const done = await runtime.get('acme', run.id);
console.log(done?.status, Object.keys(done?.steps ?? {}));
```

```bash
npx tsx run.ts
```

```text
To sales@example.com: Large sign-up: Acme Labs
Ada Lovelace from Acme Labs (120 people) just signed up.

To ada@example.com: Welcome, Ada
Hi Ada,

Thanks for signing up.

succeeded [ 'form', 'big', 'tellSales', 'welcome' ]
```

`tenantId` is required on every call: the runtime keeps each of your
customers' runs apart. `runtime.events('acme', run.id)` lists what happened,
step by step ([runs](../spec/runs.md)).

## 5. Test it

`@kraftwizard/workflow-core/testing` has a runtime on memory adapters and a fake
clock, so waits and retries take no real time. With Vitest
(`npm install -D vitest`), `welcome.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { builtInHandlers, type MailMessage } from '@kraftwizard/workflow-core/steps';
import { createTestRuntime } from '@kraftwizard/workflow-core/testing';

const definition = JSON.parse(readFileSync('welcome.json', 'utf8'));

it('welcomes a small team without telling sales', async () => {
  const sent: MailMessage[] = [];
  const h = createTestRuntime({ handlers: builtInHandlers({ mail: { send: async (m) => (sent.push(m), { messageId: 'm1' }) } }) });

  const run = await h.runtime.start(definition, { name: 'Grace Hopper', email: 'grace@example.com', company: 'Navy', teamSize: 12 }, { tenantId: 't1' });
  await h.settle(); // runs every job, moving the fake clock past delays and retries

  const done = await h.runtime.get('t1', run.id);
  expect(done?.status).toBe('succeeded');
  expect(done?.steps.tellSales.status).toBe('skipped');
  expect(sent.map((m) => m.to[0])).toEqual(['grace@example.com']);
});
```

```bash
npx vitest run
```

For a dry run that calls nothing outside — what the editor's Test button
does — use `runtime.test(definition, input, { tenantId })`: steps that call
outside services return sample output instead.

## 6. Run it on Postgres, with workers

In production, runs live in Postgres and worker processes pull steps from a
queue. A run survives restarts, and a waiting run holds no worker.

Start a database (or use your own):

```bash
docker run --name kw-pg -e POSTGRES_PASSWORD=dev -p 5432:5432 -d postgres:16
export DATABASE_URL=postgres://postgres:dev@localhost:5432/postgres
npm install pg
npm install -D @types/pg
```

`worker.ts` creates the tables (safe on every start) and works through the
queue until it's stopped:

```ts
import pg from 'pg';
import { createRuntime } from '@kraftwizard/workflow-core';
import { builtInHandlers, type MailTransport } from '@kraftwizard/workflow-core/steps';
import { migrate as migrateDatabase, postgresQueue, postgresStorage } from '@kraftwizard/workflow-core/postgres';

const mail: MailTransport = {
  async send(message) {
    console.log(`To ${message.to.join(', ')}: ${message.subject}`);
    return { messageId: `local-${message.idempotencyKey}` };
  },
};

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 15 });
await migrateDatabase(pool); // creates the kraftwizard schema, its tables and indexes

const runtime = createRuntime({
  storage: postgresStorage(pool),
  queue: postgresQueue(pool),
  handlers: builtInHandlers({ mail }),
  tenantConcurrency: 5, // no tenant takes every worker
});

const workers = runtime.work({ concurrency: 10 });
console.log('Working. Ctrl+C to stop.');

const stop = async () => {
  await workers.stop({ deadlineMs: 20_000 }); // stops taking jobs, waits up to 20 s for the ones in flight, then gives them back
  await pool.end();
};
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
```

`submit.ts` is what your web app does when the form is submitted: it starts
the run and returns at once, before any step runs.

```ts
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { createRuntime } from '@kraftwizard/workflow-core';
import { postgresQueue, postgresStorage } from '@kraftwizard/workflow-core/postgres';

const definition = JSON.parse(readFileSync('welcome.json', 'utf8'));
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const runtime = createRuntime({ storage: postgresStorage(pool), queue: postgresQueue(pool) });

const run = await runtime.start(definition, { name: 'Ada Lovelace', email: 'ada@example.com', company: 'Acme Labs', teamSize: 120 }, { tenantId: 'acme', idempotencyKey: 'submission-2' });
console.log('queued', run.id);
await pool.end();
```

Run the worker in one terminal and the submission in another:

```bash
npx tsx worker.ts
npx tsx submit.ts
```

The worker prints both emails. Start more workers, on this machine or others,
and they share the queue. A process that only starts runs, like `submit.ts`,
doesn't need handlers; the processes that call `work()` do.

## Next

- [Postgres in production](postgres.md) — tables, vacuum, pool sizes, workers, retention, monitoring and measured throughput
- [Your own steps and connectors](custom-steps.md)
- [Sending email](email.md) — SMTP and HTTP-provider mail transports
- [Generating workflows with a language model](ai.md) — `validate()`'s issues fed back to your model
- [Templates](templates.md) — eight workflows to start from
- [Writing adapters](adapters.md), [migrations](migrations.md), [versioning](versioning.md)
