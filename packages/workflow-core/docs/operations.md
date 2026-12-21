# Operations

The `@kraftwizard/workflow-core/ops` entry holds what a host runs around its
workflows: alerts, log streaming, insights, comparing runs, secret managers
and an audit log. All of it works on the host's own data and sends only where
the host says — no vendor SDK, no service of ours. The main entry and the
editor don't load it. Dedicated workers per tenant are in
[Postgres](postgres.md#dedicated-workers-ten-16).

## Alert rules

`watchAlerts` watches the runtime's events and sends each alert to every
channel you give it: functions that email, post to chat or page someone.
Rules are the same for every tenant, or a function of the tenant.

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';
import { watchAlerts, type Alert } from '@kraftwizard/workflow-core/ops';

declare function emailOwner(alert: Alert): Promise<void>;
const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue() });

const stop = watchAlerts(runtime, {
  rules: [
    { kind: 'failedRuns', threshold: 3, windowMinutes: 15 },
    { kind: 'slowRuns', seconds: 600, workflowId: 'wf_nightly_sync' },
    { kind: 'missedSchedules' },
    { kind: 'connectionProblems' },
  ],
  channels: [emailOwner],
  cooldownMinutes: 30,
});
stop();
```

The same rule for the same workflow alerts at most once per cooldown. A
channel that throws is logged, and the others still get the alert.
`memoryChannel()` keeps alerts in a list, for tests.

## Log streaming

`streamEvents` sends the runtime's events to a log service in batches, and
retries a batch the service refuses. Every connector sends the same events:
secrets already redacted by the runtime. Events never carry approval tokens
or links, which go only to the `deliverApproval` hook.

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';
import { datadogSink, splunkSink, streamEvents } from '@kraftwizard/workflow-core/ops';

const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue() });
const toDatadog = streamEvents(runtime, datadogSink({ apiKey: process.env.DD_API_KEY ?? '', site: 'datadoghq.eu' }));
const toSplunk = streamEvents(runtime, splunkSink({ url: 'https://splunk.example:8088', token: process.env.SPLUNK_HEC ?? '' }), { types: ['run.failed', 'run.timed_out'] });
await Promise.all([toDatadog.stop(), toSplunk.stop()]);
```

`httpSink` posts a JSON array anywhere; write your own `LogSink` for anything
else. OpenTelemetry still covers traces.

Without `tenants`, a stream carries every tenant's events. For a sink that
belongs to one tenant — their own Datadog, say — pass `tenants`, a list of
tenant IDs or a function that picks them:

```ts
import { datadogSink, httpSink, streamEvents } from '@kraftwizard/workflow-core/ops';

const forAcme = streamEvents(runtime, datadogSink({ apiKey: 'acme-dd-key' }), { tenants: ['acme'] });
const forEnterprise = streamEvents(runtime, httpSink({ url: 'https://logs.example/in' }), { tenants: (tenantId) => tenantId.startsWith('ent_') });
await Promise.all([forAcme.stop(), forEnterprise.stop()]);
```

## Insights

`insights(runtime, tenantId, { from, to })` reads the tenant's run history
and returns, per workflow, runs, successes and failures, the success rate,
median, 95th-percentile and average durations, and runs per day or hour. The
editor package's `WorkflowInsights` (in `@kraftwizard/workflow-builder/ops`)
draws it.

## Compare runs

`compareRuns(a, b, order?)` says where two runs' paths split — steps both ran
that left by different outputs — which steps only one ran, which statuses
differ, and which outputs differ, down to each value. `RunCompare` in
`@kraftwizard/workflow-builder/ops` shows it side by side.

## Secret managers

A step reads secrets through the credentials adapter, one tenant at a time.
Resolve them from your secret manager, cached for a short while:

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';
import { awsSecrets, cachedSecrets, secretManagerCredentials, vaultSecrets } from '@kraftwizard/workflow-core/ops';

// HashiCorp Vault, KV version 2, through its HTTP API.
const vault = vaultSecrets({
  address: 'https://vault.internal:8200',
  token: async () => process.env.VAULT_TOKEN ?? '',
  path: (tenantId, name) => `workflows/${tenantId}/${name}`,
});

// AWS Secrets Manager, through the SDK client you already have.
declare const client: { send(command: unknown): Promise<{ SecretString?: string }> };
declare class GetSecretValueCommand {
  constructor(input: { SecretId: string });
}
const aws = awsSecrets({
  getSecretValue: (SecretId) => client.send(new GetSecretValueCommand({ SecretId })),
  secretId: (tenantId, name) => `kraftwizard/${tenantId}/${name}`,
});

const runtime = createRuntime({
  storage: new MemoryStorage(),
  queue: new MemoryQueue(),
  credentials: secretManagerCredentials({ secret: cachedSecrets(process.env.SECRETS === 'aws' ? aws : vault, { ttlMs: 60_000 }) }),
});
```

Keep each tenant's secrets under a path of its own: the path functions get
the tenant ID, and a step can only ask for its own run's tenant. A missing
secret is `undefined`; a store that fails throws, and the step retries.
Values are redacted wherever they would appear.

## Plan limits: refusing a start

`beforeStart` is asked before each run is queued; throw `QuotaError` to
refuse it, and `start()` throws it on to the caller. It's told the tenant,
the workflow, the mode, and `source`, what started the run:

| `source` | Started by |
|---|---|
| `manual`, `form` | Your code's `start()`, by the trigger's type, or the `source` you pass |
| `webhook`, `email`, `record` | `createWebhookHandler`, `createEmailHandler`, a polled record change |
| `schedule` | A schedule tick, from `runSchedules()` |
| `event` | `emit()`, for an app event |
| `replay`, `rerun` | `replay()` or `rerun()` of a run, named by `replayOf` or `rerunOf` |
| `errorPath` | A failed run's error-path workflow, named by `errorPathOf` |
| `subworkflow` | A Run workflow step, named by `parent` |

So a plan at its limit can stop new starts and leave alone what runs
already in flight start. A retry isn't a start: it continues the same run,
and `beforeStart` isn't asked.

```ts
import { createRuntime, MemoryQueue, MemoryStorage, QuotaError, type StartInfo } from '@kraftwizard/workflow-core';

/** Your plan store: how many new runs a tenant has left this month. */
const runsLeft = new Map<string, number>([['acme', 0]]);
const NEW_STARTS = new Set<StartInfo['source']>(['manual', 'form', 'webhook', 'schedule', 'event', 'email', 'record']);

const runtime = createRuntime({
  storage: new MemoryStorage(),
  queue: new MemoryQueue(),
  beforeStart: ({ tenantId, mode, source }) => {
    if (mode === 'production' && NEW_STARTS.has(source) && (runsLeft.get(tenantId) ?? 0) <= 0) throw new QuotaError('This month’s runs are used up');
  },
});
```

A refused schedule tick passes: the schedule moves on to its next time, and
the refused tick doesn't start later, when the limit lifts.

**Tying a run to your own records.** `hostRef` is an opaque string of up to
200 characters, kept on the run and on every one of its events, `run.queued`
first. Pass it in `start()`'s options, or return `{ hostRef }` from
`beforeStart`, which is how the runs the runtime starts itself get one,
schedule ticks included. What `beforeStart` returns replaces what the start
gave. A meter can reserve in `beforeStart`, return the reservation's ID, and
settle it from the run's last event. A run's replays, error paths and
sub-workflows don't inherit the reference; `beforeStart` is asked for each.

**Counting a run in the step that creates it.** A count kept after the run
is created, in a `runtime.on()` listener, is lost if the process stops in
between, and the reservation goes back unused. Give the storage adapter
`onCreateRun` instead. It's called once for each run created, with the run
(`hostRef` included) and its first events, and never for a repeated delivery
that finds an earlier run. With `postgresStorage` or `postgresAdapters` it
gets the transaction that creates the run, so your write commits with the
run or not at all. If it throws, no run is created and `start()` throws its
error. `MemoryStorage` takes it too, for tests.

```ts
import { createRuntime } from '@kraftwizard/workflow-core';
import { postgresAdapters, type PgPool } from '@kraftwizard/workflow-core/postgres';

declare const pool: PgPool; // new Pool(…) from pg

export const metered = createRuntime({
  ...postgresAdapters(pool, {
    // Settles the reservation beforeStart made, in the run's own transaction.
    onCreateRun: async ({ run }, tx) => {
      if (run.mode !== 'production' || !run.hostRef) return;
      await tx.query('UPDATE run_reservations SET run_id = $1 WHERE id = $2 AND run_id IS NULL', [run.id, run.hostRef]);
    },
  }),
});
```

With row-level security, `tx` is scoped to the run's tenant. Set your own
tables' settings on it with `set_config(…, true)`.

## Audit log

The runtime reports every run action, activation and data export or deletion
to its `audit` option. Keep them in your database and answer the
editor package's `AuditLog` screen with them; `memoryAuditLog()` is a
reference store with the same query — by tenant, actor, action, target and
time — and `auditToCsv()` exports what a filter shows, with spreadsheet
formulas neutralised.

## Observability

`otelTracer` puts the runtime's spans on OpenTelemetry — `kw.job` for a job,
`kw.step` inside it for a step attempt, and `kw.run` for a whole run, from
its start to its end — and `jsonLogger` writes one JSON object per line.
Neither imports a vendor SDK: pass the `@opentelemetry/api` module you
already use.

```ts
import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';
import { jsonLogger, otelTracer, type OtelApi } from '@kraftwizard/workflow-core/ops';

declare const api: OtelApi; // import * as api from '@opentelemetry/api'

export const observed = createRuntime({
  storage: new MemoryStorage(),
  queue: new MemoryQueue(),
  tracer: otelTracer(api, { name: 'workers' }),
  logger: jsonLogger({ level: 'info', fields: { service: 'workers' } }),
});
```

A step's log lines carry `tenantId`, `runId`, `workflowId` and `stepId`; the
runtime's own carry the IDs they have. Attributes and log fields carry IDs,
never inputs or outputs, and a step's secrets are redacted from both.
`liveness()`, `readiness()`, `health()` and the gauges are in
[Postgres in production](postgres.md#monitoring).

