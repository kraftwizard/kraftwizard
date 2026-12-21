# Your own steps, triggers and connectors

A step is two halves:

- a **manifest** — plain data: the step's settings, outputs and output shape.
  The editor uses it to draw the step and its settings form; `validate()` and
  the runtime use it to check and run definitions. It's safe in the browser.
- a **handler** — a function on your server that does the work, given a
  context. The editor never imports one.

This guide builds the steps for a made-up ticketing app, Orbit: one that
creates a ticket, one that waits for the ticket to close, and a trigger. Every
example here runs end to end in CI, in the package source's
`src/docs-examples.test.ts`, against a fake
Orbit API.

## A step: manifest and handler

`orbit-steps.ts`:

```ts
import { FatalError, RetryableError, type StepHandler, type StepManifest } from '@kraftwizard/workflow-core';
import { applyAuth, escapeHtml, guardedFetch, retryAfterMs, type HttpOptions } from '@kraftwizard/workflow-core/steps';

export const createTicket: StepManifest = {
  type: 'orbit.createTicket',
  version: 1,
  label: 'Create ticket',
  group: 'Actions',
  icon: 'ticket',
  description: 'Creates a ticket in Orbit.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [
    { id: 'connection', name: 'connection', type: 'connection', connection: 'http', props: { label: 'Orbit account', required: true } },
    { id: 'title', name: 'title', type: 'text', props: { label: 'Title', required: true } },
    { id: 'priority', name: 'priority', type: 'select', props: { label: 'Priority', options: ['low', 'normal', 'urgent'] }, defaultValue: 'normal' },
    { id: 'description', name: 'description', type: 'textarea', props: { label: 'Description' } },
  ],
  output: {
    type: 'object',
    properties: { id: { type: 'string' }, url: { type: 'string', format: 'uri' } },
    required: ['id', 'url'],
  },
};

export function createTicketHandler(options: HttpOptions = {}): StepHandler {
  return async (ctx) => {
    const conn = await ctx.connection(String(ctx.settings.connection));
    const url = new URL('/v1/tickets', String(conn.data?.apiBase ?? 'https://api.orbit.example'));
    const headers = new Headers({ 'content-type': 'application/json', 'idempotency-key': ctx.idempotencyKey });
    applyAuth(conn, url, headers);
    // Orbit takes HTML: each inserted value is escaped, so a form answer can't add markup.
    const html = ctx.render(String(ctx.raw.description ?? ''), (v) => escapeHtml(v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)));
    const res = await guardedFetch(url, { method: 'POST', headers, signal: ctx.signal, body: JSON.stringify({ title: ctx.settings.title, priority: ctx.settings.priority, html }) }, options);
    if (res.status === 401) {
      await ctx.needsReauth(conn.id, 'Orbit answered 401');
      throw new FatalError('Orbit refused the connection — reconnect it', { code: 'orbit.auth' });
    }
    if (res.status === 429 || res.status >= 500) {
      throw new RetryableError(`Orbit answered ${res.status}`, { code: `orbit.${res.status}`, retryAfterMs: retryAfterMs(res.headers.get('retry-after')) });
    }
    if (!res.ok) throw new FatalError(`Orbit answered ${res.status}`, { code: `orbit.${res.status}` });
    const ticket = (await res.json()) as { id: string; url: string };
    return { output: { id: ticket.id, url: ticket.url } };
  };
}
```

In a workflow it's used like any built-in step, and later steps read its output
as `{{ticket.id}}`:

```json
{ "id": "ticket", "type": "orbit.createTicket", "settings": { "connection": "conn_orbit", "title": "Support: {{form.subject}}", "priority": "urgent", "description": "<p>From {{form.email}}</p><p>{{form.message}}</p>" } }
```

The handler takes `HttpOptions` so you can pass the outbound request guard's
DNS resolver in production and a fake `fetch` in tests (below).

### The manifest

| Key | What it's for |
|---|---|
| `type` | Dot-separated lower-camel words. Use your own prefix (`orbit.`), never a built-in group. |
| `version` | Whole number from 1. Bump it when the settings change shape, with a `migrate` hook ([migrations](migrations.md#step-versions)). |
| `label`, `group`, `icon`, `description`, `docsUrl` | What the editor's step library shows. `group` is `Triggers`, `Logic`, `Actions`, `AI` or `Utilities`. |
| `ports` | The outputs, as `{ id, label }`. One output is `[{ id: 'out', label: '' }]`; an empty list ends the run. A function of the settings when they depend on them (Switch). |
| `settings` | The settings form: fields of the forms renderer, plus `template` (may it hold `{{ }}`; text fields default to yes), `source` (options from a host data source, such as `orbit.queues`) and `connection` (which kind of connection a `connection` field picks). |
| `output` | The output's JSON Schema. The editor's variable picker reads it, and dry runs build sample output from it. |
| `outputFor` | The output's schema for given settings, when they shape it, as Transform data's keys do. `outputOf(registry, type, settings)` returns it, a built-in's own, or `output`. |
| `external` | The step calls something outside the runtime. Dry runs don't call the handler; they return sample output. |
| `wait` | `delay`, `event` or `approval`, for a step that waits ([Waits](#waits)). |
| `trigger` | The step starts runs ([Custom triggers](#custom-triggers)). |
| `event` | For a trigger: the app event that starts it through `runtime.emit()`. |
| `partner` | The step runs through the connector partner adapter ([Partner](#the-connector-partner)). |
| `migrate` | Upgrades settings written for an older `version`. |

**Settings are form schemas** (architecture rule §4). A manifest's `settings`
is a list of `SettingsField`: a forms-renderer field (`name`, `type`, `label`,
`props`, `defaultValue`, `validation`) plus the workflow keys above. The
editor turns the list into a `FormSchema` — `{ id, version, fields, settings
}` — and draws it with the MIT forms renderer, so a field type the forms
package has works in step settings too. The list is the stored shape rather
than a whole `FormSchema` because the runtime needs only the fields: their
names, types and the workflow keys, with nothing for a server to render.

`validate()` checks a node's settings against its manifest: required fields,
numbers and their range, select options (except those from a host `source`,
which your host checks), cron expressions and templates. A setting not in the
manifest is kept and passed through.

A `connection` field's `connection` key is typed as `'slack' | 'http' | 'ai' |
'partner'` today. The editor asks your connections adapter for that type. A
connector of your own uses `http` for now; the [Connection](#connection-auth-kinds)
your credentials adapter returns may carry any `type`.

### The handler's context

| Member | What it is |
|---|---|
| `settings` | Settings with templates rendered and coerced to each field's type: text to text, numbers to numbers, switches to booleans. Missing ones take the field's `defaultValue`. |
| `raw` | Settings as written, templates and all. |
| `render(template, encode?)` | Renders a template to text. `encode` encodes each inserted value for where it lands — `escapeHtml` for HTML, `encodeURIComponent` for a URL — so a value can't change its surroundings. Use it on `raw` when the output isn't plain text. |
| `value(template)` | Evaluates a template keeping the value's type: `ctx.value('{{form.goals}}')` is a list. |
| `secret(name)` | One of this tenant's secrets, from your credentials adapter. It's redacted wherever it appears later — outputs, errors, logs, events. |
| `connection(id)` | One of this tenant's app connections, with an expired OAuth token refreshed first. Its token is redacted the same way. |
| `needsReauth(id, reason)` | Marks a connection as needing the person to reconnect it ([below](#needsreauth)). |
| `idempotencyKey` | `<runId>:<stepId>`, plus `:<index>` inside a For each. The same on every attempt of this step: send it to the outside service so a retry doesn't create a second ticket. |
| `signal` | Aborted when the step times out or the run is cancelled. Pass it to `fetch`. |
| `attempt` | 1 on the first attempt. |
| `dry`, `mode`, `outcome` | `dry` is true in a dry test run; `mode` is `production` or `test`; `outcome` is what the tester chose for a waiting step. |
| `resumed` | For a step that waited, why it continued: `{ by: 'time' \| 'event' \| 'decision' \| 'deadline', payload? }`. |
| `tenantId`, `runId`, `workflowId`, `node`, `manifest`, `from`, `timezone`, `now()`, `env`, `log` | Where it runs. Use `ctx.now()`, not `Date.now()`, so tests with a fake clock work. `log` redacts secrets too, and the `env` values the host lists in `redactEnv`. |
| `addTime(amount, unit)` | Now plus `amount` of `minutes`, `hours`, `days`, or `workingHours` and `workingDays` in the workflow's business calendar — for a deadline that counts working time like the built-in waits do. |

A step times out after its `options.timeout` (seconds), or the runtime's
`stepTimeoutSeconds` (60), and never after more than `httpMaxTimeoutSeconds`
(300). A timeout aborts `signal` and is retried.

### What a handler returns

| Result | Meaning |
|---|---|
| `{ output, port?, warning?, vars? }` | Done. `output` must be JSON; `port` picks the output (default: the first); `vars` sets `{{vars.*}}`. |
| `{ wait: … }` | Suspend until a time, an event or a decision ([Waits](#waits)). |
| `{ end: { status, message? } }` | End the run as `succeeded` or `failed`. |
| `{ filtered: true, output? }` | End the run as filtered (inside a For each, end this item). |

An output over 256 KB is stored by reference through the storage adapter; one
over 10 MB fails the step with `limit.output` ([limits](postgres.md#limits)).

## Errors and retries

Throw to fail an attempt. What you throw decides whether it's retried:

| Thrown | Retried | Code recorded |
|---|---|---|
| `RetryableError(message, { code?, retryAfterMs? })` | Yes | `code`, default `step.retryable` |
| `FatalError(message, { code? })` | No | `code`, default `step.fatal` |
| A timeout (`AbortError`) | Yes | `step.timeout` |
| A template that can't be evaluated | No | `expression.invalid` or `step.template` |
| Anything else | Yes | `step.error` |

Use timeouts, 429 and 5xx as retryable, other 4xx as fatal, as the built-in
steps do. A step is retried `options.retries` times (0–10), or the workflow's
`settings.retries`, or 3. The wait is exponential from 1 s with up to 25 %
jitter (or 5 s fixed with `options.backoff: "fixed"`), at most 5 minutes, and
never less than `retryAfterMs`. Each attempt is in the run's step record, and
a `step.failed` event says whether it will retry.

Errors are recognised by shape (`code`, `retryable`), not `instanceof`, so a
`FatalError` from `@kraftwizard/workflow-core/steps` or from your own copy of
the package works the same.

## Dry runs and sample output

In a dry test run — the editor's Test button, `runtime.test()` — an `external`
step's handler isn't called. The runtime returns sample output instead:

- from `samples` on the runtime (and the editor's `samples` prop), by step type;
- otherwise built from the manifest's `output` schema (`id` becomes
  `sample_01`, a URL `https://example.com/sample`, a number `1`).

```ts
import { createRuntime, MemoryQueue, MemoryStorage, createStepRegistry, type StepManifest } from '@kraftwizard/workflow-core';

declare const createTicket: StepManifest; // from orbit-steps.ts above

const runtime = createRuntime({
  storage: new MemoryStorage(),
  queue: new MemoryQueue(),
  registry: createStepRegistry([createTicket]),
  samples: { 'orbit.createTicket': () => ({ id: 'T-123', url: 'https://orbit.example/t/T-123' }) },
});

const run = await runtime.test(definition, { email: 'ada@example.com', subject: 'Login loop' }, { tenantId: 'acme' });
console.log(run.steps.ticket.output); // { id: 'T-123', url: 'https://orbit.example/t/T-123' }
```

A step that isn't `external` runs its handler in dry runs too, with
`ctx.dry === true`; make it side-effect free or check `dry`.

## Waits

A step that waits returns `{ wait }` and holds no worker while it waits. When
the wait ends, the runtime calls the handler again with `ctx.resumed` set, and
the handler returns the step's output and port. This one waits for Orbit's
"ticket closed" event, or gives up:

```ts
import type { StepHandler, StepManifest } from '@kraftwizard/workflow-core';

export const waitForClose: StepManifest = {
  type: 'orbit.waitForClose',
  version: 1,
  label: 'Wait for ticket to close',
  group: 'Logic',
  icon: 'clock',
  description: 'Waits until Orbit says the ticket is closed, or gives up.',
  wait: 'event',
  ports: [
    { id: 'closed', label: 'Closed' },
    { id: 'timeout', label: 'Gave up' },
  ],
  settings: [
    { id: 'ticket', name: 'ticket', type: 'text', props: { label: 'Ticket ID', required: true } },
    { id: 'days', name: 'days', type: 'number', props: { label: 'Give up after (days)', min: 1, max: 30 }, defaultValue: 7 },
  ],
  output: { type: 'object', properties: { closed: { type: 'boolean' }, closedBy: { type: ['string', 'null'] } } },
};

export const waitForCloseHandler: StepHandler = (ctx) => {
  if (ctx.resumed) {
    // A test run doesn't wait: it resumes at once, with the outcome the tester chose.
    const closed = ctx.resumed.by === 'event' || (ctx.mode === 'test' && ctx.outcome !== 'timeout');
    const event = ctx.resumed.payload as { payload?: { closedBy?: string } } | undefined;
    return { output: { closed, closedBy: event?.payload?.closedBy ?? null }, port: closed ? 'closed' : 'timeout' };
  }
  return {
    wait: {
      kind: 'event',
      event: { type: 'orbit.ticketClosed', matchKey: 'ticketId', matchValue: String(ctx.settings.ticket) },
      deadline: new Date(ctx.now().getTime() + Number(ctx.settings.days) * 86_400_000),
      timeoutPort: 'timeout',
    },
  };
};
```

The three kinds of wait:

| `wait` | Ends when | `resumed.by` |
|---|---|---|
| `{ kind: 'delay', until }` | `until` passes | `time` |
| `{ kind: 'event', event: { type, matchKey, matchValue }, deadline, timeoutPort }` | Your app calls `runtime.emit(type, payload, { tenantId })` with `payload[matchKey] == matchValue`; or the deadline passes | `event` (payload: `{ type, payload, receivedAt }`), or `deadline` |
| `{ kind: 'approval', approver, message, deadline, timeoutPort, links }` | Someone calls `runtime.resumeWait(token, { decision })`; or the deadline passes | `decision`, or `deadline` |

So when Orbit tells your app a ticket closed:

```ts
const { resumed } = await runtime.emit('orbit.ticketClosed', { ticketId: 'T-1', closedBy: 'sam' }, { tenantId: 'acme' });
console.log(resumed); // the IDs of the runs that continue
```

A wait resumes exactly once, however many events, deadlines or decisions
arrive together. No wait may be longer than `waitSeconds` (30 days).

### Waiting for a callback

A step that starts outside work — rendering a document, a long export, a
human task in another system — can wait for that system to call back
. `ctx.suspend({ timeoutSeconds })` gives a single-use resume token
for the outside system and the wait to return. The run holds no worker until
your app passes the callback to `runtime.resumeWait(token, payload)`; then the
handler runs again with `resumed: { by: 'callback', payload }`. If the
timeout passes first, `resumed.by` is `deadline`, and the handler says what
that means for the step:

```ts
import type { StepHandler } from '@kraftwizard/workflow-core';

declare const docs: { render(o: { invoiceId: string; callbackToken: string; idempotencyKey: string }): Promise<void> };

export const renderPdfHandler: StepHandler = async (ctx) => {
  if (ctx.resumed?.by === 'callback') return { output: { url: String((ctx.resumed.payload as { url?: string }).url) } };
  if (ctx.resumed?.by === 'deadline') return { output: { timedOut: true }, port: 'timeout' };
  const { token, wait } = ctx.suspend({ timeoutSeconds: 2 * 3600 });
  // The token goes to the outside system only: the run stores just its hash.
  await docs.render({ invoiceId: String(ctx.settings.invoice), callbackToken: token, idempotencyKey: ctx.idempotencyKey });
  return wait;
};
```

Your callback endpoint then continues the run, exactly once:

```ts
declare const request: { token: string; body: { url: string } };

await runtime.resumeWait(request.token, { url: request.body.url });
```

A used, unknown or expired token is refused with `TokenError`. In a test
run a callback step resumes at once with `payload: { test: true }`.

In a test run, the runtime calls the handler again at once. For the built-in
waits it fakes the event or decision; for your own, `resumed.by` is `time` and
`ctx.outcome` is the outcome the tester chose, if any (`runtime.test(…, {
outcomes: { wait: 'timeout' } })`) — the handler above reads it.

## Registering with the runtime and the editor

Give the runtime the manifests in a registry and the handlers by type. The
registry starts with the 31 built-in steps:

```ts
import { createRuntime, createStepRegistry, MemoryQueue, MemoryStorage, type StepHandler, type StepManifest } from '@kraftwizard/workflow-core';
import { builtInHandlers, type HttpOptions } from '@kraftwizard/workflow-core/steps';

// From orbit-steps.ts above.
declare const createTicket: StepManifest, waitForClose: StepManifest, ticketCreated: StepManifest;
declare const waitForCloseHandler: StepHandler;
declare function createTicketHandler(options?: HttpOptions): StepHandler;

export const registry = createStepRegistry([createTicket, waitForClose, ticketCreated]);

export const orbitRuntime = createRuntime({
  storage: new MemoryStorage(), // postgresStorage(pool) in production
  queue: new MemoryQueue(),
  credentials,
  registry,
  handlers: {
    ...builtInHandlers({ mail }),
    'orbit.createTicket': createTicketHandler(),
    'orbit.waitForClose': waitForCloseHandler,
  },
});
```

A definition using a type the registry doesn't have fails validation with
`step.unknown`; a type with no handler fails at run time with
`step.noHandler`. Pass `allowedSteps` (types or groups, per tenant) to limit
which steps a tenant may use.

Give the editor the same registry. It shows your steps in its library and
draws their settings; for dry runs in the browser, give it samples (and
handlers for steps that aren't `external` and are safe in a browser):

```tsx
import { createStepRegistry, type StepManifest } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';

declare const createTicket: StepManifest, waitForClose: StepManifest, ticketCreated: StepManifest; // from orbit-steps.ts

const registry = createStepRegistry([createTicket, waitForClose, ticketCreated]);

export const Editor = () => (
  <WorkflowBuilder
    registry={registry}
    definition={definition}
    samples={{ 'orbit.createTicket': () => ({ id: 'T-123', url: 'https://orbit.example/t/T-123' }) }}
  />
);
```

Keep the manifests in a module both your server and your front end import, and
the handlers in a server-only one.

## Testing a step

`createTestRuntime` runs on memory adapters with a fake clock; `fakeCredentials`
holds connections from plain objects and records `needsReauth` calls. The
handler's `fetch` option replaces the network:

```ts
import { expect, it } from 'vitest';
import { createStepRegistry, type StepHandler, type StepManifest } from '@kraftwizard/workflow-core';
import type { HttpOptions } from '@kraftwizard/workflow-core/steps';
import { createTestRuntime, fakeCredentials } from '@kraftwizard/workflow-core/testing';

// From orbit-steps.ts above.
declare const createTicket: StepManifest, waitForClose: StepManifest;
declare const waitForCloseHandler: StepHandler;
declare function createTicketHandler(options?: HttpOptions): StepHandler;

it('creates a ticket, then finishes when Orbit closes it', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetch = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ id: 'T-1', url: 'https://orbit.example/t/T-1' }), { status: 201, headers: { 'content-type': 'application/json' } });
  };
  const h = createTestRuntime({
    registry: createStepRegistry([createTicket, waitForClose]),
    handlers: { 'orbit.createTicket': createTicketHandler({ fetch }), 'orbit.waitForClose': waitForCloseHandler },
    credentials: fakeCredentials({
      connections: { acme: [{ id: 'conn_orbit', type: 'http', auth: { kind: 'bearer', token: 'orbit_token' }, data: { apiBase: 'https://api.orbit.example' } }] },
    }),
  });

  const run = await h.runtime.start(definition, { email: 'ada@example.com', subject: 'Login loop', message: 'Help' }, { tenantId: 'acme' });
  await h.runtime.drain(); // runs what's due: the ticket is created, then the run waits
  expect((await h.runtime.get('acme', run.id))?.status).toBe('waiting');
  expect(new Headers(calls[0].init.headers).get('idempotency-key')).toBe(`${run.id}:ticket`);

  await h.runtime.emit('orbit.ticketClosed', { ticketId: 'T-1', closedBy: 'sam' }, { tenantId: 'acme' });
  await h.runtime.drain();
  expect((await h.runtime.get('acme', run.id))?.status).toBe('succeeded');
});
```

`h.settle()` instead of `drain()` also moves the fake clock to each delayed job
— retries, delays, deadlines — so a seven-day timeout runs in milliseconds. The
test file runs these cases and more: a 503 with `Retry-After` retried with the
same idempotency key, a 400 failing at once, a 401 flagging the connection, a
private API address refused, and dry runs with and without samples.

## Custom triggers

### App events

The simplest trigger for something that happens in your app is the built-in
App event (`trigger.event`). Activate the workflow, then emit the event: the
runtime starts every active workflow of that tenant listening for it, and
continues every run waiting for it.

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';

const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue() });

await runtime.activate(
  {
    id: 'wf_deal_won',
    schemaVersion: 1,
    name: 'Deal won',
    nodes: [
      { id: 'won', type: 'trigger.event', settings: { event: 'deal.won' } },
      { id: 'big', type: 'logic.filter', settings: { logic: 'all', conditions: [{ left: '{{won.payload.amount}}', op: 'gte', right: '10000' }] } },
    ],
    edges: [{ id: 'e1', from: 'won', to: 'big' }],
  },
  { tenantId: 'acme' }
);

// Where your app records the win. The key makes a repeated emit start nothing new.
const { started } = await runtime.emit('deal.won', { dealId: 'D-1', amount: 24000 }, { tenantId: 'acme', idempotencyKey: 'D-1' });
console.log(started.map((r) => r.id));
```

The run's input is `{ type, payload, emittedAt }`, so steps read
`{{won.payload.amount}}`. The editor lists your events through the `events`
data source; `deactivate(tenantId, workflowId)` stops a workflow listening.

Register each event with its payload's schema on the registry you
give the runtime and the editor. `emit()` then refuses a payload that doesn't
fit (`InputError`, `input.invalid`) before anything starts, and
`outputOf(registry, 'trigger.event', { event })` types `{{won.payload.…}}` for
autocomplete:

```ts
import { createStepRegistry } from '@kraftwizard/workflow-core';

const registry = createStepRegistry().registerEvent({
  type: 'deal.won',
  label: 'Deal won',
  payload: { type: 'object', properties: { dealId: { type: 'string' }, amount: { type: 'number' } }, required: ['dealId'] },
});
console.log(registry.events().map((e) => e.label)); // the editor's `events` source can list these
```

An event nobody registered is passed through unchecked.

### A trigger of your own

A manifest with `trigger: true` is a trigger, listed under Triggers in the
editor's library. Give it the app event it starts on, as `event`, and
`runtime.emit()` starts every active workflow with that trigger too,
with the event's payload as the trigger's output:

```ts
import type { StepManifest } from '@kraftwizard/workflow-core';

export const ticketCreated: StepManifest = {
  type: 'orbit.ticketCreated',
  version: 1,
  label: 'Ticket created',
  group: 'Triggers',
  icon: 'ticket',
  trigger: true,
  event: 'orbit.ticketCreated',
  description: 'Starts a run when a ticket is created in Orbit.',
  ports: [{ id: 'out', label: '' }],
  settings: [{ id: 'queue', name: 'queue', type: 'select', source: 'orbit.queues', props: { label: 'Queue' } }],
  output: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' }, queue: { type: 'string' } } },
};
```

```ts
// In your handler for Orbit's webhook: every active workflow of this tenant that starts on a created ticket runs.
const ticket = { id: 'T-9', title: 'URGENT: checkout down', queue: 'vip' };
const { started } = await runtime.emit('orbit.ticketCreated', ticket, { tenantId: 'acme', idempotencyKey: ticket.id });
```

`runtime.activate` records the event on the activation (`activation.event`),
which is how the storage adapter's `findEventListeners` finds it. A trigger
without `event` starts nothing on its own: start its runs with
`runtime.start(definition, input, { tenantId })` when the thing happens.

## Connectors

A connector is the steps for one outside service plus the connection they use.
Credentials never appear in a definition: a `connection` setting holds an ID,
and your credentials adapter turns it into a `Connection` when a step runs.

### The credentials adapter

```ts
import { FatalError, type Connection, type CredentialsAdapter } from '@kraftwizard/workflow-core';

interface ConnectionRow {
  connection: Connection;
  refreshToken?: string;
}
interface OAuthClient {
  refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }>;
}

export class AppCredentials implements CredentialsAdapter {
  /** `${tenantId}/${name}` → value. Use your own tables, encrypted at rest. */
  readonly secrets = new Map<string, string>();
  /** `${tenantId}/${connectionId}` → row. */
  readonly connections = new Map<string, ConnectionRow>();
  readonly flagged: string[] = [];

  constructor(private readonly oauth: OAuthClient) {}

  async secret(tenantId: string, name: string) {
    return this.secrets.get(`${tenantId}/${name}`);
  }

  async connection(tenantId: string, connectionId: string) {
    return this.connections.get(`${tenantId}/${connectionId}`)?.connection;
  }

  async refresh(tenantId: string, connectionId: string) {
    const row = this.connections.get(`${tenantId}/${connectionId}`);
    if (!row?.refreshToken) throw new FatalError(`Connection ${connectionId} can’t be refreshed`, { code: 'connection.refresh' });
    const t = await this.oauth.refresh(row.refreshToken);
    // Providers rotate refresh tokens: save the new one before using the access token.
    row.refreshToken = t.refreshToken;
    row.connection = { ...row.connection, auth: { kind: 'oauth2', accessToken: t.accessToken, expiresAt: new Date(Date.now() + t.expiresIn * 1000).toISOString() }, status: 'ok' };
    return row.connection;
  }

  async needsReauth(tenantId: string, connectionId: string, reason: string) {
    const row = this.connections.get(`${tenantId}/${connectionId}`);
    if (row) row.connection = { ...row.connection, status: 'needs_reauth' };
    this.flagged.push(`${tenantId}/${connectionId}: ${reason}`); // tell the person: a banner, an email
  }
}
```

Rules every credentials adapter keeps:

- **Only this tenant's.** Return `undefined` for a secret or connection the
  tenant doesn't have, even if another tenant has one with that name.
- **Secrets by name.** Templates read `{{secrets.NAME}}`; webhook triggers read
  `webhook:<workflowId>` and, while you rotate, `webhook:<workflowId>:previous`.
- **No secrets in definitions.** A connection setting holds only the ID.

There's no conformance suite for credentials adapters; test yours with the
runtime as above.

### Connection auth kinds

`Connection` is `{ id, type, auth, data?, status? }`. `data` holds anything
else a step needs (an API base URL, a model, an account ID). `applyAuth(conn,
url, headers)` from `@kraftwizard/workflow-core/steps` applies any of these:

| `auth.kind` | Fields | Sent as |
|---|---|---|
| `bearer` | `token` | `Authorization: Bearer <token>` |
| `apiKey` | `in: 'header' \| 'query'`, `name`, `value` | That header, or that query parameter |
| `basic` | `username`, `password` | `Authorization: Basic …` |
| `oauth2` | `accessToken`, `expiresAt?` | `Authorization: Bearer <accessToken>` |

Every token, key and password a step gets through `ctx.connection` is redacted
from what the run stores.

`AUTH_SCHEMES` describes each scheme as the editor's connection form
shows it: `apiKey`, `bearer` and `basic`, whose fields are the `auth` keys
above, and `oauth2.authorizationCode` and `oauth2.clientCredentials`, whose
fields (client ID and secret, token and authorization URLs, scopes) configure
your OAuth flow, which ends in an `oauth2` access token you refresh. Fields of
type `password` are secrets: keep them in your store, never in a definition.
`BUILT_IN_CONNECTIONS` lists which schemes each built-in connection type takes.

### Testing a connection

A connection type can declare a test call, such as Slack's
`auth.test`. `testConnection` makes it on your server with the connection's
credentials, through the outbound guard, and never throws for a failed check;
return what it gives from your connections adapter's `test`, and the editor
shows it beside the connection:

```ts
import { BUILT_IN_CONNECTIONS } from '@kraftwizard/workflow-core';
import { testConnection } from '@kraftwizard/workflow-core/steps';

const slack = BUILT_IN_CONNECTIONS.find((c) => c.type === 'slack')!; // POST https://slack.com/api/auth.test, failing on ok = false
const result = await testConnection(slack, (await credentials.connection('acme', 'conn_slack'))!);
// { ok: true, status: 200, message: 'Connection works' }, or { ok: false, needsReauth: true, … } on a 401 or 403
```

Your own types declare theirs the same way: `{ type: 'orbit', label: 'Orbit',
auth: ['bearer'], test: { url: 'https://api.orbit.example/v1/me', failWhen:
'error' } }`.

### Token refresh

When a step asks for an `oauth2` connection whose `expiresAt` is less than 30
seconds away, and your adapter has `refresh`, the runtime calls it first and
uses what it returns. Steps of one process that need the same connection at
once share one refresh. Across processes the runtime doesn't coordinate: if
your provider rotates refresh tokens, take a lock in `refresh` (a row lock on
the connection, say) and re-read the row inside it, so two workers don't both
spend the same refresh token.

If refreshing fails for good (the person revoked access), mark the connection
in your own store and throw `FatalError`; anything else thrown is retried.

### needsReauth

A step that gets a 401 calls `ctx.needsReauth(connectionId, reason)`. The
runtime calls your adapter's `needsReauth` and records a
`connection.needsReauth` event on the run, so the run inspector can flag the
step. The built-in HTTP, Slack and AI steps do this on 401s and revoked
tokens. Show the person a Reconnect prompt; the editor's connection field
offers one through its connections adapter. `connectionUses(definition)` lists
every step setting that holds a connection ID, so you can flag each step that
uses the connection, not only the one that failed.

### The connector partner

The CRM, spreadsheet and task steps (`crm.create`, `sheets.append`,
`task.create`) and the Record changed trigger go through one
`PartnerAdapter`, so a unified-API partner can change without touching a
workflow. Pass yours to `builtInHandlers`:

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';
import { builtInHandlers, FakePartner, pollRecordTrigger } from '@kraftwizard/workflow-core/steps';

const partner = new FakePartner(); // in memory, for tests and demos; your own PartnerAdapter in production
const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue(), handlers: builtInHandlers({ partner }) });

// The Record changed trigger polls: call this on your own schedule and keep the cursor.
let cursor: string | undefined;
const { started, cursor: next } = await pollRecordTrigger(runtime, partner, { tenantId: 'acme', definition, cursor });
cursor = next;
console.log(started.length, cursor);
```

A `PartnerAdapter` has four methods — `createRecord`, `appendRow`,
`createTask` and `poll` — each given the tenant, the connection ID and an
`idempotencyKey` to pass on. Throw `RetryableError` or `FatalError` as a step
does. `FakePartner` is the reference: it returns the same result for a repeated
idempotency key, and `poll` returns a cursor. `pollRecordTrigger` starts one
run per record change, never two for the same change. The partner itself is
not chosen yet; this adapter is the seam.

#### More than one partner

A workflow names a connection, never a partner, so the same workflow runs on
any partner. `@kraftwizard/workflow-core/partners` adds:

- **`routedPartner()`**, which sends each call to the partner that holds the
  step's connection, from your connection records. Tenants can be on
  different partners; moving one is a change to your connection records,
  not to any workflow. A connection no partner holds fails the step
  (`partner.unknown`) rather than running against the wrong one.
- **`httpPartner()`**, a partner over a small HTTP contract, for a partner
  behind a service of yours. It POSTs JSON to `/records`, `/rows`, `/tasks`,
  `/changes` and `/lists` under `baseUrl` — the operation's fields without the tenant
  or key — with the tenant in `x-kw-tenant`, the step's key in
  `idempotency-key` and your token as a bearer token. The answers are what
  the `PartnerAdapter` methods return. 429 and 5xx are retried, 401 and 403
  fail with `partner.auth`, and the request guard applies (`allowHost` lets
  your own internal service through).
- **`describePartnerConformance()`**, the behaviour every partner adapter
  must have — once per idempotency key, rows in order, due dates kept, each
  change once from its cursor — to run against yours, as the storage and
  queue suites are.

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';
import { builtInHandlers, FakePartner } from '@kraftwizard/workflow-core/steps';
import { httpPartner, routedPartner } from '@kraftwizard/workflow-core/partners';

declare function partnerOfConnection(tenantId: string, connectionId: string): Promise<'service' | 'demo' | undefined>;

const partner = routedPartner({
  partners: {
    service: httpPartner({ baseUrl: 'https://connectors.internal/v1', token: async (tenantId) => `token-for-${tenantId}`, allowHost: (h) => h === 'connectors.internal' }),
    demo: new FakePartner(),
  },
  partnerOf: (tenantId, connectionId) => partnerOfConnection(tenantId, connectionId),
});

export const runtime2 = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue(), handlers: builtInHandlers({ partner }) });
```

**The pickers.** The CRM step's pipeline and stage, the sheet step's
spreadsheet and the Record changed trigger's records are pickers whose
choices come from the partner. A partner lists them with its optional
`list({ tenantId, connectionId, list, pipeline?, query? })`, where `list` is
`crm.pipelines`, `crm.stages` (a pipeline's), `sheets.files` or `sources`;
over HTTP that's a POST to `/lists`, answered `{ items: [{ value, label }] }`.
The editor asks your `dataSources` for `partner.crm.pipelines` and the rest;
answer them with `partnerOptions()`:

```ts
import { FakePartner, partnerOptions } from '@kraftwizard/workflow-core/steps';

const partner = new FakePartner();
const tenantId = 'acme';

// One data source for every partner picker: the editor passes the step's connection and settings.
export const partnerSource = (source: string) => (c: { connection?: string; settings: Record<string, unknown> }) => partnerOptions(partner, { tenantId, source, connection: c.connection, settings: c.settings });
```

A partner without `list`, or a step with no connection yet, gets no choices,
and the person types the value as before.

Adapters for named partners (Nango, Paragon, Pipedream Connect) wait on a
choice among them; each will be a `PartnerAdapter` that
passes the conformance suite, so adding one changes no workflow.

### The outbound request guard

Steps that call URLs a person typed, or that a connection holds, must not
reach your private network. `guardedFetch` checks every hop, redirects
included, and refuses:

- anything but `http:` and `https:`, and credentials in the URL;
- `localhost`, `*.localhost`, `*.internal` and wildcard-DNS names such as
  `*.nip.io`, with or without a trailing dot, and private, loopback,
  link-local (including `169.254.169.254`), carrier-grade NAT, multicast,
  NAT64, 6to4, Teredo, IPv4-compatible and site-local addresses, IPv4 and
  IPv6.

By default (no `fetch` of your own) the request goes through Node's `http`
and `https` with a lookup that resolves the name, refuses a private address
and connects only to the address it checked, so a name that resolves
to a public address once and a private one the next time can't slip
through. `resolveHost` replaces Node's resolver; `allowHost` lets through
hosts you trust; `blockHost` refuses more; `httpsOnly` refuses `http:` URLs,
a redirect's included, except to hosts `allowHost` lets through (code
`http.insecure`):

```ts
import { builtInHandlers, guardUrl, type GuardOptions } from '@kraftwizard/workflow-core/steps';

const guard: GuardOptions = { allowHost: (host) => host === 'billing.internal' };

export const handlers = builtInHandlers({ mail, ...guard }); // and createTicketHandler(guard)

await guardUrl(new URL('https://api.orbit.example/v1/tickets'), guard); // throws FatalError (code http.private) for a private address
```

With your own `fetch`, the guard checks each URL — and what `resolveHost`
returns — before the call, but the connection is yours to pin. To keep the
default's pinning, hand the requests your `fetch` doesn't handle itself to
`pinnedFetch(guard)`:

```ts
import { builtInHandlers, pinnedFetch, type GuardOptions } from '@kraftwizard/workflow-core/steps';

const guard: GuardOptions = { httpsOnly: true, allowHost: (host) => host === 'fakes.internal' };
const pinned = pinnedFetch(guard);
const fakes = (url: string, init: RequestInit) => fetch(url, init); // your fakes for tests and demos

export const handlers = builtInHandlers({
  mail,
  ...guard,
  fetch: (url, init) => (new URL(url).hostname === 'fakes.internal' ? fakes(url, init) : pinned(url, init)),
});
```

For strict isolation, also send step traffic through an egress proxy that
refuses private ranges.
