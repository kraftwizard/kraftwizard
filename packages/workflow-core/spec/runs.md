# Runs

A run is one execution of one version of a definition, for one tenant. The runtime advances it a step at a time: load the run's saved state, run the next step, save the result. Nothing about a run lives only in memory between steps, so any worker can take the next step, and a crash loses at most the step in flight — which then runs again.

## The version on every run

A run records, when it starts:

- `workflowId` and `version` — the host's identity for the definition;
- `definitionHash` — `definitionHash(definition)`, the SHA-256 of its canonical JSON;
- `schemaVersion` — the format version after migration.

The runtime keeps the exact definition it started from, by hash, in storage. Every later step of the run — including steps after a resume days later, and a retry from the failed step — runs on that definition, whatever has been published since.

## States

```text
queued → running ⇄ waiting
           │  ⇅ paused
           └→ succeeded | failed | filtered | cancelled | timed_out
```

| State | Meaning |
|---|---|
| `queued` | Accepted and durably queued; no step has run |
| `running` | A step is running or due |
| `waiting` | Suspended on a delay, an event or an approval; holds no worker |
| `paused` | Stopped by the host — one run with `pause()`, or a whole workflow or tenant through the `paused` option, held before its next step — and continues from saved state with `resume()` or `resumeHeld()` |
| `succeeded` | Reached an End that says succeeded, or ran out of steps |
| `failed` | A step failed with `onError: stop`, or an End says failed |
| `filtered` | A Filter's conditions didn't match, or a preview submission was ignored |
| `cancelled` | Cancelled by the host |
| `timed_out` | Over its active time or total duration |

The last five are final. Only `failed` and `timed_out` start the workflow's error path.

## The run record

What `runtime.get(runId)` returns and the run inspector reads:

```ts
interface RunRecord {
  id: string;
  tenantId: string;
  workflowId: string;
  version: number | null;
  definitionHash: string;
  schemaVersion: number;
  mode: 'production' | 'test';
  testMode?: 'dry' | 'live';
  status: RunStatus;
  input: unknown;                      // the trigger's input
  trigger: { nodeId: string; type: string };
  idempotencyKey?: string;
  replayOf?: string;                   // the run whose input this one reused
  rerunOf?: { runId: string; version: number | null; definitionHash: string };
  migratedFrom?: Array<{ version: number | null; definitionHash: string; at: string; by: string }>;
  parent?: { runId: string; nodeId: string; depth: number };   // the run whose Run workflow step started this one
  queuedAt: string; startedAt?: string; endedAt?: string;
  activeMs: number;                    // time spent running steps, waits excluded
  steps: Record<string, StepRecord>;   // by step ID; steps never reached are absent
  waiting?: WaitRecord;     // once every branch waits: the first of waits
  waits?: WaitRecord[];     // parallel branches' waits
  error?: { nodeId?: string; code: string; message: string };
  output?: unknown;                    // the last step's output
}

interface StepRecord {
  status: 'running' | 'succeeded' | 'failed' | 'skipped' | 'waiting';
  port?: string;                       // the output taken
  output?: unknown;                    // inline up to 256 KB
  outputRef?: string;                  // otherwise, a storage reference
  attempts: Array<{ startedAt: string; endedAt?: string; error?: { code: string; message: string; retryable: boolean } }>;
  iterations?: Array<{ index: number; status: 'succeeded' | 'failed'; output?: unknown }>;  // For each
  skipReason?: 'branch' | 'disabled';
  warning?: string;                    // a failure continued past
}
```

Times are ISO 8601 in UTC. Secrets never appear anywhere in a record, and values a host marks sensitive can be kept as a hash only.

### Personal data not stored

A host can mark paths "don't store" with the runtime's `dontStore` option: a list, or a function of the tenant and workflow. Paths read like templates without braces — `form.phone`, `crm.contact.email`, `vars.contact`, `form.people.*.ssn` (`*` matches any key or array index). The first segment is a step ID (the trigger's ID also covers `input`) or `vars`.

While a run is in progress the values are stored as usual, because later steps read them. When it finishes, each marked value in `input`, the steps' outputs (inline or in a blob), their For each iterations, `output` and `vars` is replaced with `sha256:` and the hex SHA-256 of the value's canonical JSON, and `hashedPaths` lists the paths that matched. Equal values give equal hashes, so run history can still show that two runs had the same value. A run with `hashedPaths` can't be retried or replayed.

## Steps in a run

- A step runs when the step before it finished and chose the output leading to it. A step on an output that wasn't chosen is recorded as `skipped` with `skipReason: 'branch'`, together with every step reachable only through it.
- A disabled step is `skipped` with `skipReason: 'disabled'`, and the run continues from its first output.
- Each attempt is recorded. A retryable failure (timeouts, 429, 5xx, `RetryableError`) is retried with backoff and jitter up to the step's `retries`, honouring `Retry-After`; a fatal one (`FatalError`, other 4xx) is not. A setting whose template can't be evaluated — bad syntax, or a result over the expression budget — fails the step at once with `expression.invalid`. Retries never count as extra runs.
- Every attempt of a step gets the same idempotency key: `<runId>:<stepId>`, plus `:<index>` inside a For each.
- A step with an `error` connection that fails for good is recorded as failed with `port: "error"`, its output holds `{ error: { code, message } }`, and the run continues down that connection; the step's other outputs are skipped. This comes before `onError`.
- With `onError: 'continue'`, a step that fails for good is recorded as failed with a `warning`, its output holds `{ error: { code, message } }`, and the run continues from its first output.
- A For each runs its body once per item, in order. With `onItemError: 'stop'` the first failed item fails the loop; with `continue` it is recorded and the next item runs. Its output (`{ count, results, failed }`) is ready when the run continues from Done.
- A Filter that doesn't match ends the run as `filtered` — except inside a For each body, where it ends only that item's iteration. An End ends the run with its status. A run with no step left to run ends `succeeded`.

## Suspend and resume

Delay, Wait until, Wait for event and Request approval suspend the run: the step is recorded as `waiting`, the run's state is saved with a wait record, and the worker moves on. A waiting run holds no worker, connection or memory.

```ts
interface WaitRecord {
  nodeId: string;
  kind: 'delay' | 'event' | 'approval';
  since: string;
  resumeAt?: string;        // delay: when to continue
  deadline?: string;        // event and approval: when the timeout output runs
  timeoutPort?: string;     // 'timeout' or 'expired'
  event?: { type: string; matchKey: string; matchValue: string };
  approver?: string;
  tokenHashes?: string[];   // approval: hashes of the resume tokens
  iteration?: number;       // inside a For each
}
```

- **Delay and Wait until** schedule a wake-up at `resumeAt`. A time already past continues at once.
- **Wait for event** continues on its `received` output with the first event of that type, for the same tenant, whose payload field `matchKey` equals `matchValue` (rendered when the wait began) and that was emitted after the wait began. At `deadline` it continues on `timeout`.
- **Request approval** creates single-use resume tokens — random, scoped to the tenant and the run, stored only as hashes — and emits `approval.requested` with what an inbox needs: approver, message and deadline. The tokens — and, when `links` is on, approve and reject links — go to the host's `deliverApproval` hook only, never into an event. Each token is bound to its approver. `runtime.resumeWait(token, { decision, comment })` continues on `approved` or `rejected`, recorded as decided by that approver; at `deadline` it continues on `expired`. (`runtime.resume(runId)` is for paused runs.)

**Exactly once.** Resuming is a compare-and-set on the wait record: whichever comes first — a resume, a matching event, or the deadline — wins, and the others find the wait gone and do nothing. A used or expired token gets a clear error (`TokenError`): `token.expired`, "This link expired on 2026-03-04 09:00 UTC; ask for a new one", even after the request expired and its hashes are gone — a token carries the time it expires after a dot, which picks the message and nothing else — and `token.invalid`, "already been used, or never existed", for one used or unknown. Calling `resume` twice continues the run once.

Approve and reject links open a confirmation page in the host's app, which then calls `resumeWait`: mail scanners follow links, so a link alone never decides. The token and links go to the `deliverApproval` hook only; no event, live or stored, holds them.

In test runs nothing waits: the tester picks the outcome, delays are skipped, retries happen without their backoff, and the run continues at once.

### Breakpoints and saved test cases

A test run started with `breakpoints` pauses before each of those steps — on every pass of a loop — with `run.paused` (`by: "breakpoint"`), holding its state like any paused run. `runtime.continueTest(tenantId, runId)` runs the step it paused before and goes on to the next breakpoint or the end; `{ stop: true }` cancels it instead. Production runs never stop at breakpoints.

`runtime.runTestCases(definition, { tenantId })` runs the definition's saved `tests` — dry unless `testMode: "live"` — and returns, for each, whether it passed and what didn't match. A host can require every case to pass before publishing; the editor does with `requireTestCases`.

### Parallel branches

Two or more connections from one output start a branch each. Branches share the run's step outputs and variables, and take turns: each job runs one step of the next ready branch, so a slow branch never holds up another for more than a step. A branch that waits — a delay, an event, an approval, a callback — steps aside, its wait recorded in `run.waits`, and the others go on; so does a branch backing off before a retry. The run's status is `waiting`, with `waiting` set to the first of `waits`, only once every branch waits. Each wait resumes on its own, exactly once, as above; `decide(tenantId, runId, decision, { nodeId })` names the approval when several wait at once.

A Merge with `mode: "all"` waits for every branch that can still reach it, then continues once, with `joined` listing the steps the branches arrived from; a branch that ends, is filtered or takes a path away from the Merge isn't waited for. A Merge with `mode: "first"` continues with the first branch to arrive, and later ones end there (`branch.ended`, `reason: "joined"`). A branch with nowhere to go ends; a Filter ends only its branch. The run ends when its last branch does — as `filtered` when that branch was filtered — or at once when a step fails without an error output, or at an End step. Retrying a failed parallel run continues every branch that hadn't finished, and branches that were waiting ask again. Parallel branches inside a loop are reserved for a later release (`parallel.loop`). Branches meet only at a Merge (`parallel.join`).

A wait that ends while another branch's step runs doesn't make that step run again: the worker carries the ended wait onto its save. Waiting in parallel needs a storage adapter that finds `run.waits` (`multipleWaits`); both reference adapters do.


### Flow control

A workflow's `settings.flow` shapes its production runs; test runs, replays and error-path runs are never held. A throttled run waits `queued` for the next window with room, recorded once with `flow.throttled` (`scope: "workflow"`, `until`). A debounced run waits `seconds` after it is triggered; if a later run with the same key arrived meanwhile, it ends `filtered` with `flow.debounced`, and the latest runs. A batched trigger joins the queued run for its key and window, which starts when the window ends with every trigger in its input's `items` and a `flow.batched` event (`count`); a full batch opens the next one, and a repeated delivery joins none. A step over a connection's or provider's limit waits for its window, with `flow.throttled` (`scope: "connection:<id>"` or `"provider:<name>"`, `until`) — in a parallel run, the other branches go on meanwhile. Priority moves the run's jobs up to 64 places ahead (`high`) or behind (`low`) in the tenant-fair queue, so a tenant's urgent work goes first without taking more than its share. Throttles and debounce count through the storage adapter's `bump`; a runtime whose adapter lacks it refuses such workflows when a run starts.

### Answering the caller

A webhook trigger normally answers at once — 202 with the run ID — and no step runs inside the request. With `respond: "step"` and `respondStep` naming a step, `createWebhookHandler` keeps the request open while workers run the steps, for at most `respondTimeout` seconds (1 to 30), checking the run every `pollMs` (100 ms). Once the step has run, it answers 200 with the step's output as the JSON body (an output that isn't an object comes as `{ value }`). If the step or the run fails first, it answers 500 with the run ID and the error's code; if the run ends without the step — another branch, a Filter — 200 with the run ID and the step's or run's status; if time runs out, 202 with the run ID and `timedOut: true`. Every answer carries the run ID in an `x-kw-run-id` header. The run itself carries on either way. The step must run once: not inside a loop.

### Preview submissions

A host passes `preview: true` to `start()` for a submission made from a form's preview. When the workflow's `trigger.form` ignores preview submissions — its `skipTests`, on unless set to `false` — no step runs: the run is recorded as a test run (`mode: 'test'`, `testMode: 'dry'`) that is already `filtered`, with the events `run.queued` and `run.filtered` (`reason: 'preview'`), so it never counts as production usage and nothing is queued. The idempotency key still applies. With `skipTests: false`, or with any other trigger, `preview` changes nothing.

### Email received

Mail reaches a run through the host: its inbound-mail service parses each message, routes it to a tenant and workflow, and passes it to the function `createEmailHandler({ runtime, storage })` returns. A run starts only when the workflow's active version starts on `trigger.email`, one of the message's recipients (To or Cc, compared by address, ignoring case and display names) is the trigger's `address`, and the subject contains `subjectContains`, ignoring case, when it is set. Otherwise the answer is `{ status: 'ignored', reason }`, with `workflow`, `address` or `subject`. The trigger's output is `from`, `to`, `subject`, `text`, `html` (when the mail has one), `attachments` (`name`, `size`, `contentType` and the host's `ref`; never the bytes) and `receivedAt`. A message's `messageId` is its idempotency key (`email:<messageId>`), so a repeated delivery answers `{ status: 'duplicate' }` with the first run's ID. Each mail counts against the tenant's inbound limit as a `start`; a refused limit, quota or payload cap is thrown, so the mail service can retry or bounce the message.

### Working time

Delay, Wait for event and Request approval count their wait in plain time, or — with the unit `workingHours` or `workingDays` — in the workflow's business calendar (`settings.calendar`, [format.md](format.md#workflow-settings)). The deadline is worked out when the wait begins and recorded in the wait record, so the run shows exactly when it will continue. A calendar named rather than given is looked up through the runtime's `calendars(tenantId, name)` option; a name it doesn't know fails the step with `calendar.missing`.

### Approval rules

A Request approval can have more approvers than its `approver` — one per line in `approvers` — and a `rule` for their decisions: `any` (the default: the first decision decides), `all` (every approver must approve; the first rejection rejects), or `count` (`required` approvals approve; once too many have rejected for that to happen, it is rejected). Each approver gets a token of their own, so a link says who decided; the wait keeps the approvers, the rule, `tokenApprovers` (token hash → approver) and the `votes` so far. Under `all` and `count`, each decision is a vote, recorded with an `approval.voted` event (`approvals`, `rejections`, `needed`), its token used up; the same approver can't vote twice, and `decide()` refuses anyone who isn't an approver. When the votes settle it, `approval.decided` follows and the run continues on `approved` or `rejected`, with every vote in the output's `votes`. At the deadline it continues on `expired`, with the votes so far.

`remindEvery` hours, the approvers who haven't decided get new tokens in an `approval.reminded` event (`pending`), until the deadline. `escalateAfter` hours, `escalateTo` gets a token in an `approval.escalated` event and can then decide alone, whatever the rule. In both, the tokens reach the `deliverApproval` hook only, one per approver in `to`. A test run decides at once with the outcome the tester chose.

### Sub-workflows

A Run workflow step (`flow.subworkflow`) starts a run of another workflow with the input its `input` lines build, then waits for it like any other wait (kind `workflow`, the run in `child`, `deadline` after `timeout` hours). Its `version` is `active` — the version active when the step runs — or a version number, which needs the runtime's `loadWorkflow` option unless it is the active one. Either way the run it starts records that version and definition hash and stays on them, whatever is published meanwhile. The started run carries `parent: { runId, nodeId, depth }`; the step's record carries `childRunId`.

When the started run succeeds or is filtered, the step succeeds with `{ runId, status, version, output }` — `output` being that run's output, the last step's. When it fails, times out or is cancelled, the step fails with `subworkflow.failed`, and the step's own error settings decide what happens: its error output or Continue apply, retries don't start the other workflow again. At the deadline the started run is cancelled and the step fails with `subworkflow.timeout`; cancelling the run cancels the runs its steps wait for. With `wait: false` the step continues at once with `status: "started"`. Workflows calling workflows stop at the runtime's `subworkflowDepth` (5) with `limit.depth`. A test run runs the other workflow as a test run, to the end, at once. Each started run is a run of its own: it counts toward usage and shows in run lists.

### Decision forms

A Request approval can carry a decision form in its `form` setting: a `@kraftwizard/forms-core` form schema whose fields use the types `text`, `textarea`, `email`, `number`, `select`, `radio`, `checkbox` or `date`. The wait record and the `approval.requested` event carry the form, so the host's inbox can draw it with the form renderer. `resumeWait(token, { decision, values })` and `decide(tenantId, runId, decision, { by, comment, values })` check the answers against the form — required fields, types, options, `min`, `max` and `maxLength` — and refuse ones that don't fit with `DecisionValuesError` (`approval.values`, an issue per field) without resuming. The checked answers, declared fields only and numbers as numbers, become `{{<step>.values.<field>}}`. A host can replace the check with the runtime's `checkDecision` option. A test run that chooses the outcome answers with sample values that pass the form.
## Events

The runtime emits a typed event for everything that happens to a run. Each event has the same envelope:

```ts
interface RunEvent {
  schema: 'kw.run-event/1';
  id: string;                // unique; consumers de-duplicate on it
  type: RunEventType;
  at: string;
  tenantId: string;
  runId: string;
  workflowId: string;
  version: number | null;
  nodeId?: string;
  data?: Record<string, unknown>;
  hostRef?: string;          // the run's hostRef, when it has one
}
```

`hostRef` is the host's own reference for the run: opaque to the runtime, given by `start()`'s options or returned by `beforeStart`, and kept on the run record and on every event of the run, `run.queued` first — schedule ticks and the runtime's other starts included, when `beforeStart` gives one. Runs a run starts don't inherit it.

| Type | When | `data` |
|---|---|---|
| `run.queued` | Accepted | `mode`, `trigger` |
| `run.started` | The first step starts | |
| `run.waiting` | Suspended | the wait record, without token hashes |
| `run.resumed` | Continued after a wait | `by`: `time`, `event`, `decision` or `deadline` |
| `run.paused`, `run.cancelled` | By the host — `by: "switch"` when its workflow or tenant is paused | `by` |
| `run.succeeded`, `run.failed`, `run.filtered`, `run.timed_out` | Finished | `error` when failed or timed out |
| `step.started` | An attempt starts | `attempt` |
| `step.succeeded` | A step finished | `port`, `ms` |
| `step.failed` | An attempt failed | `attempt`, `error`, `retryable`, `willRetry`, `retryInMs` |
| `step.skipped` | Skipped | `reason` |
| `step.waiting` | A step suspended the run | `kind` |
| `loop.item` | A For each item or Repeat pass finished | `index`, `status` |
| `flow.throttled`, `flow.debounced`, `flow.batched` | Flow control held, replaced or batched the run | `scope`, `until`; `by`; `count` |
| `branch.started`, `branch.ended` | A parallel branch started, or ended | `from`, `port`; `reason`: `end`, `filtered` or `joined` |
| `approval.requested`, `approval.decided`, `approval.expired` | An approval's life | `approver`, `message`, `deadline`, and with several approvers `approvers` and `rule`; `decision`, `by`, `comment`. Never a token or a link. |
| `approval.voted`, `approval.reminded`, `approval.escalated` | Approval rules | `by`, `decision`, `approvals`, `rejections`, `needed`; `pending`; `to` |
| `schedule.fired`, `schedule.missed` | A schedule tick ran or was missed | `due` |
| `connection.needsReauth` | A step got a 401 from an app connection | `connectionId` |
| `limit.reached` | The run reached one of its limits; the step or run fails, or times out, with that code | `limit`: `limit.steps`, `limit.wait`, `limit.output`… |

The schema is versioned: new types and new `data` keys can appear in a minor release; a change to an existing one is a new `schema` value. Subscribers run asynchronously and can't block or crash a run.

## Audit events

Run events say what happened to a run; audit events say who did something. The runtime calls the `audit` option with one for every run action (`cancel`, `pause`, `resume`, `retry`, `replay`), every approval decision, every `activate` and `deactivate`, and every `deleteRuns`, `exportTenant` and `deleteTenant`. It keeps none itself: the host stores them, and builds its audit log from them.

```json
{
  "schema": "kw.audit/1",
  "id": "aud_…",
  "at": "2026-03-02T10:00:00.000Z",
  "tenantId": "acme",
  "actor": { "type": "user", "id": "u_ada", "name": "Ada" },
  "action": "run.cancelled",
  "target": { "type": "run", "id": "run_…", "workflowId": "wf_leads" },
  "data": {}
}
```

Each action takes the actor from the host as its last argument: an `Actor`, a user ID (`{ type: 'user', id }`), or nothing, which records `{ type: 'api', id: 'host' }`. A decision made through an approval link records the approver given in `by`, or `{ type: 'system', id: 'approval-link' }`. An audit sink that throws is logged and never undoes the action.

## A tenant's data

`runtime.exportTenant(tenantId)` returns everything stored for a tenant as JSON (`kw.tenant-export/1`): definition snapshots, activations, schedules, and every run with its state, events and stored payloads. `runtime.deleteTenant(tenantId)` removes all of it, and the tenant's queued jobs, from the storage and queue adapters; in the reference adapters no row or stored payload is left, and resume tokens stop working. Logs and metrics are the host's: the runtime only hands them to its logger. Stop the tenant's triggers before deleting: a step running at that moment can't save and stops.

## Operators: skip a failed step, export a run

**Skip a failed step.** `runtime.skip(tenantId, runId, { output, port?, by })` continues a failed run past the step that failed, as if it had returned `output`. The output must fit the step's output schema (`OutputSchemaError`, `output.invalid`, with each problem), and `port` must be one of the step's outputs (default its first). The step is recorded as succeeded with `manual: { by, at }` and keeps its failed attempts; the run carries on from that output, and an audit event `run.step_skipped` names who did it. A run with values not stored can't skip.

**Export a run.** `runtime.exportRun(tenantId, runId, { sensitive })` and the pure `runExport({ run, events, definition, sensitive })` give one JSON file for a support ticket: `kw.run-export/1` with the record, its events, the definition of its version, and `runtime: { ran, exported }` — the version that ran it (`RunRecord.runtimeVersion`, stamped on every run) and the one exporting. Secrets are never in it, because the runtime never stores them; paths in `sensitive` (`form.phone`, a step ID then a path) become `"[masked]"` in the input and the steps' outputs.

### Callbacks

A custom step can wait for an outside system with `ctx.suspend({ timeoutSeconds })`, which returns a single-use token and a `{ kind: 'callback' }` wait. The wait record keeps only the token's hash. `resumeWait(token, payload)` resumes it once, calling the handler again with `resumed: { by: 'callback', payload }`; the deadline calls it with `resumed: { by: 'deadline' }`. A callback is not an approval: `decide()` refuses it, and it records no `approval.decided` or audit event.
