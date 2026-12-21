# The definition

```json
{
  "$schema": "https://workflow.kraftwizard.com/schema/workflow-1.json",
  "id": "wf_lead_route",
  "schemaVersion": 1,
  "version": 14,
  "name": "New lead → qualify → route",
  "description": "…",
  "settings": { "timezone": "Europe/London", "retries": 3 },
  "nodes": [
    { "id": "form", "type": "trigger.form", "name": "Form submitted", "settings": { "form": "signup" }, "x": 0, "y": 0 },
    { "id": "route", "type": "logic.if", "settings": { "logic": "all", "conditions": [{ "left": "{{form.score}}", "op": "gte", "right": "70" }] } }
  ],
  "edges": [
    { "id": "e1", "from": "form", "to": "route" },
    { "id": "e2", "from": "route", "to": "deal", "port": "true" }
  ],
  "meta": { "owner": "sales-ops" }
}
```

## Workflow

| Key | Type | Rules |
|---|---|---|
| `id` | string, required | Stable within the host's tenant. The runtime never invents one. |
| `schemaVersion` | integer, required | The format version: `1`. A definition without one is format 0 and is migrated. A larger one than the runtime knows is refused with “upgrade the runtime”. |
| `version` | integer ≥ 1 | The host's version number. A published version never changes. |
| `name`, `description` | string | Display only. |
| `settings` | object | Below. |
| `nodes` | array, required | The steps. At most 500. |
| `edges` | array, required | The connections. |
| `requires` | array of strings | The features added after v1 that the definition uses ([below](#features-after-v1)). `migrate()` keeps it up to date. |
| `layout` | object | The canvas's sticky notes and groups: `notes: [{ id, text, x, y, width?, height?, color? }]` — plain text, never HTML — and `groups: [{ id, label, nodes, color? }]`, a labelled frame around the steps listed, which follows them as they move. `color` is `yellow`, `blue`, `green`, `pink` or `gray`. The runtime ignores it, so it needs no feature in `requires`; an older editor keeps it as an unknown key. |
| `tests` | array | Saved test cases: `[{ id, name, input, outcomes?, pins?, expect: { status?, ran?, skipped?, outputs? } }]`. `runtime.runTestCases()` runs each as a test run and checks it: the run's status, the steps that must run or must not, and outputs — every key given must match. Runs never read them, so they need no feature in `requires`. |
| `meta` | object | Host metadata. Kept as-is through every load and save, at every level. |

Any other key is kept as-is too, so a definition saved by a newer release survives a round trip through an older editor.

### Features after v1

The format only grows: nothing a v1 definition means ever changes. A feature added later gets a name, and a definition that uses it lists the name in `requires`. A runtime refuses a definition that requires a feature it doesn't know (`feature.unsupported`, "upgrade @kraftwizard/workflow-core"), so an older runtime turns it away instead of running it wrongly. `migrate()` adds the names of the features a definition uses; editors save what `migrate()` returns. A name is never reused or given another meaning.

| Feature | What it adds |
|---|---|
| `errorOutputs` | An `error` connection from any step but a trigger or End |
| `approvalForms` | A decision form on Request approval |
| `businessCalendars` | A `calendar` in the workflow's settings, or a delay or timeout with the unit `workingHours` or `workingDays` |
| `approvalRules` | More `approvers` on Request approval, a `rule` other than `any`, `remindEvery`, or escalation |
| `parallelBranches` | Two or more connections from one output, and Merge with `mode: "all"` |
| `flowControl` | Anything in the workflow's `settings.flow` |
| `respondToCaller` | A webhook trigger with `respond: "step"`: the caller gets a step's output |
| `subworkflows` | The Run workflow step (`flow.subworkflow`) |
| `whileLoops` | The Repeat step (`logic.while`): while and until loops |
| `mcpTools` | The Call MCP tool step (`mcp.call`) |
| `startForms` | An input `form` on Manual start, in the decision form's shape: a run starts only with input that fits it (`input.invalid`), numbers as numbers |
| `switchConditions` | A Switch with `mode: "conditions"`: cases that are conditions rather than values |
| `httpErrorChecks` | HTTP request's `errorWhen`: a 200 whose body says it failed fails the step (`http.bodyError`) |
| `customCode` | The Run code step (`code.run`). Not a built-in step: a runtime has it only when the host registers `CODE_STEP` and runs the `./sandbox` entry, so one without it refuses the definition (`step.unknown`) |

### Workflow settings

| Key | Meaning |
|---|---|
| `timezone` | IANA time zone for dates and the default for schedules. Default `UTC`. |
| `retries` | Default retries (0–10) for steps that don't set their own. Default 3. |
| `limits.activeSeconds`, `limits.totalSeconds` | This workflow's run limits, within the runtime's maximums. |
| `calendar` | The business calendar that delays and timeouts in `workingHours` or `workingDays` count in: `{ timezone?, days?, hours?, holidays? }` — working days 1 (Monday) to 7 (Sunday), default Monday to Friday; `hours: { start, end }` as `HH:MM`, default 09:00 to 17:00; `holidays` as `YYYY-MM-DD` — or the name of a calendar the host keeps, which the runtime's `calendars` option looks up. Without one, working time is Monday to Friday, 09:00 to 17:00, in the workflow's time zone. A working day is one day's working hours, so a 2-working-day timeout started on Friday at 15:00 runs out on Tuesday at 15:00. |
| `flow` | Flow control for production runs: `priority` (`low`, `normal`, `high`); `throttle: { limit, seconds, key? }` — at most `limit` runs start per `seconds` window, per `key`, the rest waiting for the next window; `debounce: { seconds, key? }` — of runs with one key less than `seconds` apart, only the last runs and the others end `filtered`; `batch: { size, seconds, key? }` — triggers within one `seconds` window, up to `size`, start one run whose trigger output is `{ items }`; `steps: [{ connection | provider, limit, seconds }]` — at most `limit` steps per `seconds` that use a connection, or whose type starts with a provider such as `slack`. A `key` is a template over the trigger's output. Batching and debounce don't go together. |
| `errorPath.workflowId` | Another workflow started when a run fails, with the failed run's ID, step and error as its input. It runs at most once per failed run, and a failure inside it never triggers it again. |
| `host` | Values of the host's own workflow settings fields (EMB). |

## Steps (`nodes`)

| Key | Type | Rules |
|---|---|---|
| `id` | string, required | `^[A-Za-z_][A-Za-z0-9_]{0,63}$`. Unique in the workflow, never reused for a different step, and independent of position. It is also the step's output namespace: `{{enrich.body}}`. It can't be `vars`, `run`, `env`, `secrets`, `item`, `index`, or the name of an expression function of the first release. A step named after a function added since (such as `get` or `addDays`) is allowed, with a warning: in its workflow's expressions the name means the step, and the function is out of reach. |
| `type` | string, required | A registered type: dot-separated lower-camel words, e.g. `http.request`. Host types take the host's prefix, e.g. `orbit.createTicket`. |
| `name` | string | Display name. Renaming a step never changes its `id`. |
| `typeVersion` | integer ≥ 1 | The manifest version the settings were written for. Missing means 1. Older ones migrate on load; a newer one than the registry knows is an error. |
| `settings` | object, required | Keyed by the manifest's settings fields. Each value is a literal or, where the field allows it, a template (see [expressions.md](expressions.md)). |
| `options` | object | `retries` (0–10), `backoff` (`exponential` or `fixed`), `timeout` (seconds), `onError` (`stop`, the default, or `continue`), `notes`. |
| `disabled` | boolean | Runs pass straight through: the step is skipped and the run continues from its first output. |
| `x`, `y` | number | Canvas position. The runtime ignores them. |
| `meta` | object | Host metadata. |

## Connections (`edges`)

| Key | Type | Rules |
|---|---|---|
| `id` | string, required | Unique among the edges. |
| `from`, `to` | step IDs, required | Both must exist. Nothing connects into the trigger; nothing connects a step to itself. |
| `port` | string | The output it leaves from, on steps with more than one: `true`/`false`, `case0`…`caseN` and `default`, `approved`/`rejected`/`expired`, `received`/`timeout`, `each`/`done` (For each's Each item, and Repeat's Repeat). Omitted for a step's single output (`out`). `error`, on any step but a trigger or one with no outputs (End, `edge.fromEnd`), is the run's path when the step fails for good. |

**Parallel branches**. Two or more connections from one output run their branches in parallel, and a Merge brings them back: with `mode: "first"` it continues with the first branch to arrive, with `mode: "all"` it waits for every branch that can still reach it ([runs.md](runs.md#parallel-branches-flw-14)). A definition that uses either requires `parallelBranches`; runtimes from before it reported a second connection from one output as `edge.fanout` and Merge's `"all"` as `feature.unsupported`. Parallel branches inside a loop's body are reserved (`parallel.loop`). Parallel branches meet only at a Merge: any other step that two of them can reach would run once for each, so `validate()` refuses it (`parallel.join`). Runtimes from before this check ran such a step once per branch, with the same idempotency key.

The graph has no cycles. Repetition is a loop step, whose body is the steps reachable from its `each` output and not from its `done` output:

- **For each** (`logic.loop`) runs the body once per item, one item at a time, with `{{item}}` and `{{index}}`; then the run continues from `done`.
- **Repeat** (`logic.while`) runs the body again and again: with `mode: "while"` while its conditions match, checked before each pass; with `mode: "until"` until they match, checked after each pass, so the body runs at least once. Its conditions read the body's outputs from the last pass (empty before the first), `vars`, and `{{index}}` as the passes run so far; inside the body `{{index}}` is the pass, from 0. It never runs more than `cap` passes (at most the runtime's `loopItems`): at the cap, `atCap: "fail"` (the default) fails the step with `limit.loopPasses`, and `"done"` continues from `done` with `capped: true`.

A loop inside another loop's body is reserved for a later release.

## Triggers

A workflow has exactly one trigger: a step whose manifest says `trigger`. The run starts there with the trigger's input as that step's output, so a form trigger with ID `form` gives `{{form.<field>}}`.

## Settings values

A manifest's settings fields say what each value may be ([steps.md](steps.md)):

- `text`, `textarea`, `code` — a string; a template unless the field says otherwise.
- `number` — a number, or a string that is a single template evaluating to a number.
- `switch` — `true` or `false`; never a template.
- `select` — one of the listed options; or, for a field with a host data source, a value the host checks.
- `conditions` — a list of `{ left, op, right }` rows; `op` is one of `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `notContains`, `startsWith`, `endsWith`, `empty`, `notEmpty`. Both sides are templates, so `{{score.value}}` and `70` both work. Two sides that both look like numbers compare as numbers, otherwise as text. `empty` holds for nothing, text of only spaces, a list of only blank values and a record with no keys, as forms read a value; a list holding a record isn't empty, and `false` and `0` are values.
- `cases` — a Switch's cases when it matches by conditions (`mode: "conditions"`): a list of `{ label, logic?, conditions }`, where `logic` is `all` (the default) or `any` and `conditions` are rows as above. Each case is an output, `case0`…`caseN` in order, labelled with its `label`; the first case whose conditions match wins, and Other (`default`) takes the rest. With `mode: "conditions"`, `value` and the value `cases` are kept but unused; with `mode: "value"` (the default), `rules` is.
- `cron` — a five-field cron expression.
- `connection` — an app connection's ID. Never a secret.

A secret is used only whole, as text: `{{secrets.NAME}}` on its own in a template, as in `Authorization: Bearer {{secrets.API_KEY}}`. Redaction finds a secret's own text, so nothing worked out from it may be saved: no function, pipe or operator on it, no property or index of it, no `{{secrets}}` as a whole, no comparing it (a condition, Switch's value), no number field, and none in Run code or Run workflow, whose code or run could rework or save it unredacted. `validate()` refuses each (`secret.use`); runtimes from before this check ran them.

## Validation

`validate(definition, { registry?, allowedSteps? })` migrates first, then returns every issue as `{ code, level, message, nodeId?, edgeId?, field?, path? }`, where `path` is a JSON Pointer. Errors stop a run and block publishing; warnings don't.

| Code | Level | Meaning |
|---|---|---|
| `format.shape` | error | Not the shape above |
| `format.version` | error | A newer format than the runtime knows |
| `trigger.none`, `trigger.many` | error | No trigger, or more than one |
| `step.unknown` | error | A type the registry doesn't have |
| `step.version` | error | Settings written for a newer manifest version |
| `step.notAllowed` | error | A type the tenant's allowlist doesn't permit |
| `id.invalid`, `id.duplicate`, `id.reserved` | error | A step ID that breaks the rules above |
| `id.shadowsFunction` | warning | A step named after an expression function added since the first release: the name means the step in this workflow's expressions, so calling the function there is `template.function` |
| `edge.duplicate`, `edge.dangling`, `edge.self`, `edge.toTrigger` | error | A connection that breaks the rules above |
| `edge.port` | error | From an output the step doesn't have |
| `edge.fromEnd` | error | An `error` connection out of a step with no outputs, such as End, which finishes the run. Runtimes from before this check accepted it, and it never ran |
| `edge.fanout` | error | Two connections from one output — reported only by runtimes from before parallel branches |
| `parallel.loop` | error | Two connections from one output inside a loop's body: reserved for a later release |
| `parallel.join` | error | Parallel branches meet at a step that isn't a Merge, which would run once for each branch |
| `graph.cycle` | error | A cycle |
| `graph.unreachable` | error | A step the trigger never reaches |
| `feature.unsupported` | error | A reserved feature ([reserved.md](reserved.md)), or a `requires` name this runtime doesn't know |
| `flow.invalid` | error | Flow control that can't be used: an unknown priority, a limit or window out of range, a broken key template, batching with debounce, a step limit naming both or neither a connection and a provider |
| `tests.invalid` | warning | A saved test case without an ID or name, or naming a step that doesn't exist |
| `layout.invalid` | warning | A note or group that can't be drawn: no ID, a duplicate one, an unknown colour, a group framing a step that doesn't exist |
| `respond.step` | error | The step a webhook answers its caller with doesn't exist, isn't connected to the trigger, or is inside a loop |
| `calendar.invalid` | error | A business calendar that can't be used: an unknown time zone, working days outside 1–7, hours that don't end after they start, a holiday that isn't a date |
| `approval.rule` | error | A Request approval needs more approvals than it has approvers |
| `approval.form` | error | A Request approval's decision form can't be used: no fields, a duplicate or invalid name, an unsupported type, a choice without options |
| `trigger.form` | error | A Manual start's input form can't be used, for the same reasons |
| `field.required`, `field.type`, `field.option`, `field.range`, `field.cron` | error | A setting that is missing or doesn't fit its field |
| `template.unclosed`, `template.empty`, `template.syntax`, `template.function`, `template.pipe` | error | A broken template |
| `secret.use` | error | A secret used other than whole, as text ([above](#settings-values)): in a function, pipe or operator, by a property or index, compared, as a number, or in Run code or Run workflow |
| `ref.unknown`, `ref.order`, `ref.loop` | error | A template reads a step or namespace that doesn't exist, doesn't run first, or exists only inside a loop (`{{item}}` only inside a For each) |
| `loop.body`, `loop.nested` | error | A loop with nothing on its `each` output, or one inside another |
| `branch.none`, `branch.open` | warning | Outputs with nothing connected: those runs end there |

Codes are stable; messages may change and are for people.

## Migrations

`migrate(definition)` returns `{ definition, changes, fromVersion }`. It is pure (the input is untouched) and idempotent (migrating its output changes nothing). It runs format migrations from the definition's `schemaVersion`, then each step's manifest migration from its `typeVersion`. The editor and the runtime both migrate everything they load.

**Format 0 → 1** (the prototype's shape): adds `schemaVersion`; gives every connection an ID; connects the single output of approvals, waits and loops to their first port (`approved`, `received`, `each`); replaces display text used as setting values (`success` → `succeeded`, `HMAC signature` → `hmac`); turns a text run timeout into `limits.activeSeconds`; and drops the old text `errorPath`, saying so in `changes`.

## Version and identity

Every run records the workflow `id`, its `version`, and `definitionHash(definition)` — a SHA-256 of the definition's canonical JSON — so a run can always be matched to the exact content it ran, even if a host reuses a version number ([runs.md](runs.md)).
