# Built-in steps

<!-- Generated from src/steps/manifests.ts by `npm run spec:steps`. Do not edit by hand. -->

The 31 built-in steps (Q1): what each one’s settings hold, and what its output holds as `{{<stepId>.<path>}}`. Every manifest is version 1.

## Triggers

### `trigger.form` — Form submitted

Starts a run when a form is submitted. Its answers are {{<id>.<field>}}. *(trigger)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `form` | select | Form | required; options from the host’s `forms` source |
| `skipTests` | switch | Ignore preview submissions | default `true` |

| Output | Type | Notes |
|---|---|---|
| `(the output)` | object | The submission’s answers, by field name. The editor reads their types from the form’s schema. |

### `trigger.webhook` — Webhook

Starts a run when your app or another service sends an HTTP request. *(trigger)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `method` | select | Method | default `"POST"`; one of `POST`, `PUT`, `GET` |
| `path` | text | Path |  |
| `auth` | select | Verify requests with | default `"hmac"`; one of `hmac`, `token`, `none` |
| `respond` | select | Answer the caller | default `"accepted"`; one of `accepted`, `step` |
| `respondStep` | select | Step | options from the host’s `steps` source |
| `respondTimeout` | number | Wait at most (seconds) | default `10`; accepts `{{ }}`; 1–30 |

| Output | Type | Notes |
|---|---|---|
| `method` | string |  |
| `deliveryId` (optional) | string | The sender’s delivery ID; a repeat starts nothing new. |
| `headers` | object |  |
| `query` (optional) | object |  |
| `body` | object | The parsed JSON or form body. |

### `trigger.schedule` — Schedule

Starts runs on a cron schedule, in an explicit time zone. *(trigger)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `cron` | cron | Cron expression | required; default `"0 9 * * 1-5"` |
| `timezone` | select | Time zone | default `"UTC"`; options from the host’s `timezones` source |

| Output | Type | Notes |
|---|---|---|
| `firedAt` | string | When this tick was due, in UTC. |
| `cron` | string |  |
| `timezone` | string |  |

### `trigger.manual` — Manual start

Starts a run from a Run now button or your code, with the inputs you name. *(trigger)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `inputs` | textarea | Inputs |  |
| `form` | decisionForm | Input form |  |

| Output | Type | Notes |
|---|---|---|
| `(the output)` | object | The inputs, by name, plus `_start` with who started the run and how. |

### `trigger.event` — App event

Starts a run when your app emits an event it registered, such as deal.stageChanged. *(trigger)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `event` | select | Event | required; options from the host’s `events` source |

| Output | Type | Notes |
|---|---|---|
| `type` | string |  |
| `payload` | object | The event’s payload, as registered with registerEvent(). |
| `emittedAt` | string | When the app emitted it. |

### `trigger.record` — Record changed

Polls a connected app and starts a run for each new or changed record. *(trigger; runs through the connector partner adapter)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `connection` | connection | App | required; a `partner` connection ID |
| `source` | select | Records | required; options from the host’s `partner.sources` source |
| `event` | select | When a record is | default `"updated"`; one of `created`, `updated`, `deleted` |

| Output | Type | Notes |
|---|---|---|
| `event` | `created` / `updated` / `deleted` |  |
| `record` | object | The record as the app returns it; `id` is always present. |
| `previous` (optional) | object | The record before the change, when the app provides it. |

### `trigger.email` — Email received

Starts a run for mail sent to an inbound address your app provides. *(trigger)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `address` | text | Address | required |
| `subjectContains` | text | Only when the subject contains |  |

| Output | Type | Notes |
|---|---|---|
| `from` | string |  |
| `to` (optional) | list of string |  |
| `subject` | string |  |
| `text` | string |  |
| `html` (optional) | string |  |
| `attachments` (optional) | list of object |  |
| `receivedAt` | string | When the mail arrived. |

## Logic

### `logic.if` — If / else

Sends the run down Yes or No depending on conditions.

Outputs: `true` (Yes), `false` (No).

| Setting | Field | Label | Notes |
|---|---|---|---|
| `logic` | select | Match | default `"all"`; one of `all`, `any` |
| `conditions` | conditions | Conditions | required; default `[{"left":"","op":"eq","right":""}]` |

| Output | Type | Notes |
|---|---|---|
| `result` | boolean |  |

### `logic.switch` — Switch

Sends the run to the first case that matches a value or conditions, or to Other.

Outputs: `case0` (case A), `case1` (case B), `default` (Other) — one per case line, as `case0`, `case1`…, plus `default`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `mode` | select | Match | default `"value"`; one of `value`, `conditions` |
| `value` | text | Value | required; accepts `{{ }}` |
| `cases` | textarea | Cases | required |
| `rules` | cases | Cases |  |

| Output | Type | Notes |
|---|---|---|
| `value` | any | The value compared; null with conditions. |
| `matched` | string or null | The matching case, or null for Other. |

### `logic.filter` — Filter

Continues only when conditions match; otherwise the run ends as filtered.

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `logic` | select | Match | default `"all"`; one of `all`, `any` |
| `conditions` | conditions | Conditions | required; default `[{"left":"","op":"eq","right":""}]` |

| Output | Type | Notes |
|---|---|---|
| `passed` | boolean |  |

### `logic.delay` — Delay

Waits before the next step, without holding a worker. *(waits (delay))*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `amount` | number | Wait | required; default `10`; accepts `{{ }}`; 1– |
| `unit` | select | Unit | default `"minutes"`; one of `minutes`, `hours`, `days`, `workingHours`, `workingDays` |

| Output | Type | Notes |
|---|---|---|
| `resumedAt` | string | When the wait ended. |

### `logic.waitUntil` — Wait until

Waits until a date and time taken from your data. A time already past continues at once. *(waits (delay))*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `until` | text | Date and time | required; accepts `{{ }}` |

| Output | Type | Notes |
|---|---|---|
| `until` | string | The time waited for. |
| `resumedAt` | string | When the wait ended. |

### `logic.waitForEvent` — Wait for event

Pauses until a matching app event arrives, or the timeout passes. *(waits (event))*

Outputs: `received` (Received), `timeout` (Timed out).

| Setting | Field | Label | Notes |
|---|---|---|---|
| `event` | select | Event | required; options from the host’s `events` source |
| `matchKey` | text | Payload field | required |
| `matchValue` | text | Must equal | required; accepts `{{ }}` |
| `timeout` | number | Time out after | required; default `7`; accepts `{{ }}`; 1– |
| `unit` | select | Unit | default `"days"`; one of `minutes`, `hours`, `days`, `workingHours`, `workingDays` |

| Output | Type | Notes |
|---|---|---|
| `received` | boolean |  |
| `event` (optional) | object |  |
| `event.type` (optional) | string |  |
| `event.payload` (optional) | object | The event’s payload. |
| `event.receivedAt` (optional) | string | When it arrived. |

### `logic.loop` — For each

Runs the steps on Each item once per item of a list, one at a time, then continues on Done.

Outputs: `each` (Each item), `done` (Done).

| Setting | Field | Label | Notes |
|---|---|---|---|
| `items` | text | Items | required; accepts `{{ }}` |
| `onItemError` | select | If an item fails | default `"stop"`; one of `stop`, `continue` |
| `cap` | number | At most | default `1000`; accepts `{{ }}`; 1–1000 |

| Output | Type | Notes |
|---|---|---|
| `count` | number |  |
| `results` | list of object |  |
| `failed` | number |  |

### `logic.while` — Repeat

Runs the steps on Repeat again and again while, or until, conditions match — never more than its limit — then continues on Done.

Outputs: `each` (Repeat), `done` (Done).

| Setting | Field | Label | Notes |
|---|---|---|---|
| `mode` | select | Repeat | default `"while"`; one of `while`, `until` |
| `logic` | select | Match | default `"all"`; one of `all`, `any` |
| `conditions` | conditions | Conditions | required; default `[{"left":"","op":"eq","right":""}]` |
| `cap` | number | At most (passes) | required; default `100`; accepts `{{ }}`; 1–1000 |
| `atCap` | select | At the limit | default `"fail"`; one of `fail`, `done` |

| Output | Type | Notes |
|---|---|---|
| `count` | number | Passes run. |
| `capped` | boolean | Whether it stopped at its limit. |
| `results` | list of object |  |
| `failed` | number |  |

### `logic.merge` — Merge

Brings branches back onto one path.

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `mode` | select | Continue | default `"first"`; one of `first`, `all` |

| Output | Type | Notes |
|---|---|---|
| `from` | string | The step the run arrived from. |
| `joined` (optional) | list of string | When it waited for every branch: the steps the branches arrived from. |

### `flow.subworkflow` — Run workflow

Runs another workflow with the input you give it, waits for it to finish, and continues with its output.

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `workflow` | select | Workflow | required; options from the host’s `workflows` source |
| `version` | text | Version | default `"active"` |
| `timeout` | number | Give up after (hours) | default `24`; accepts `{{ }}`; 1–720 |
| `input` | textarea | Input | accepts `{{ }}` |
| `wait` | switch | Wait for it to finish | default `true` |

| Output | Type | Notes |
|---|---|---|
| `runId` | string | The run it started. |
| `status` | `succeeded` / `filtered` / `started` | How that run ended — or started, when this step doesn’t wait. |
| `version` (optional) | number or null | The version it ran. |
| `output` (optional) | object | That run’s output: the last step’s. |

### `flow.end` — End

Ends the run with a status and a message.

Outputs: none — the run ends here.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `status` | select | End as | default `"succeeded"`; one of `succeeded`, `failed` |
| `message` | text | Message | accepts `{{ }}` |

| Output | Type | Notes |
|---|---|---|
| `status` | `succeeded` / `failed` |  |
| `message` (optional) | string |  |

## Actions

### `email.send` — Send email

Sends an email through the mail transport your app provides. *(external: dry runs return sample output)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `to` | text | To | required; accepts `{{ }}` |
| `cc` | text | Cc | accepts `{{ }}` |
| `subject` | text | Subject | required; accepts `{{ }}` |
| `body` | textarea | Message | required; accepts `{{ }}` |
| `replyTo` | text | Reply to | accepts `{{ }}` |

| Output | Type | Notes |
|---|---|---|
| `messageId` | string |  |
| `accepted` | list of string |  |
| `rejected` (optional) | list of string |  |

### `slack.message` — Slack message

Posts a message to a Slack channel. *(external: dry runs return sample output)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `connection` | connection | Slack workspace | required; a `slack` connection ID |
| `channel` | select | Channel | required; options from the host’s `slack.channels` source |
| `message` | textarea | Message | required; accepts `{{ }}` |
| `unfurl` | switch | Show link previews | default `false` |

| Output | Type | Notes |
|---|---|---|
| `ok` | boolean |  |
| `channel` | string |  |
| `ts` | string | Slack’s message timestamp, its ID. |
| `permalink` (optional) | string |  |

### `http.request` — HTTP request

Calls any HTTP API — the fallback when there’s no dedicated step. *(external: dry runs return sample output)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `method` | select | Method | default `"GET"`; one of `GET`, `POST`, `PUT`, `PATCH`, `DELETE` |
| `url` | text | URL | required; accepts `{{ }}` |
| `auth` | select | Authentication | default `"none"`; one of `none`, `connection` |
| `connection` | connection | Connection | a `http` connection ID |
| `query` | code | Query parameters | accepts `{{ }}` |
| `headers` | code | Headers | accepts `{{ }}` |
| `bodyType` | select | Body | default `"json"`; one of `json`, `form`, `raw` |
| `timeout` | number | Timeout (seconds) | default `30`; accepts `{{ }}`; 1–300 |
| `body` | code | Body | accepts `{{ }}` |
| `sendIdempotencyKey` | switch | Send an Idempotency-Key header | default `false` |
| `allowErrors` | switch | Continue on 4xx and 5xx responses | default `false` |
| `errorWhen` | text | Fail when the body says |  |

| Output | Type | Notes |
|---|---|---|
| `status` | number |  |
| `statusText` (optional) | string |  |
| `headers` | object |  |
| `body` | any | Parsed JSON when the response is JSON, otherwise text. Large bodies are stored by reference. |

### `crm.create` — Create CRM record

Creates a deal, contact or company in a connected CRM. *(external: dry runs return sample output; runs through the connector partner adapter)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `connection` | connection | CRM | required; a `partner` connection ID |
| `object` | select | Record | default `"deal"`; one of `deal`, `contact`, `company` |
| `pipeline` | select | Pipeline | options from the host’s `partner.crm.pipelines` source |
| `stage` | select | Stage | options from the host’s `partner.crm.stages` source |
| `owner` | text | Owner | accepts `{{ }}` |
| `title` | text | Title or name | required; accepts `{{ }}` |
| `fields` | code | More fields | accepts `{{ }}` |

| Output | Type | Notes |
|---|---|---|
| `id` | string |  |
| `url` (optional) | string |  |
| `record` (optional) | object | The record as the CRM returned it. |

### `sheets.append` — Add row

Appends a row to a spreadsheet, such as Google Sheets. *(external: dry runs return sample output; runs through the connector partner adapter)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `connection` | connection | Spreadsheet app | required; a `partner` connection ID |
| `spreadsheet` | select | Spreadsheet | required; options from the host’s `partner.sheets.files` source |
| `sheet` | text | Tab | default `"Sheet1"`; accepts `{{ }}` |
| `row` | text | Values | required; accepts `{{ }}` |

| Output | Type | Notes |
|---|---|---|
| `row` | number | The new row’s number. |
| `range` (optional) | string |  |
| `values` | list of any |  |

### `task.create` — Create task

Creates a task in a connected task app. *(external: dry runs return sample output; runs through the connector partner adapter)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `connection` | connection | Task app | required; a `partner` connection ID |
| `title` | text | Task | required; accepts `{{ }}` |
| `assignee` | text | Assignee | accepts `{{ }}` |
| `due` | text | Due | accepts `{{ }}` |
| `notes` | textarea | Notes | accepts `{{ }}` |

| Output | Type | Notes |
|---|---|---|
| `id` | string |  |
| `url` (optional) | string |  |
| `due` (optional) | string or null |  |

### `approval.request` — Request approval

Pauses until someone approves or rejects, or the request expires. *(waits (approval))*

Outputs: `approved` (Approved), `rejected` (Rejected), `expired` (Expired).

| Setting | Field | Label | Notes |
|---|---|---|---|
| `approver` | text | Approver | required; accepts `{{ }}` |
| `message` | textarea | Request | accepts `{{ }}` |
| `timeout` | number | Expires after | default `48`; accepts `{{ }}`; 1–720 |
| `timeoutUnit` | select | Unit | default `"hours"`; one of `hours`, `workingHours`, `workingDays` |
| `links` | switch | Include approve and reject links | default `true` |
| `form` | decisionForm | Decision form |  |
| `approvers` | textarea | More approvers | accepts `{{ }}` |
| `rule` | select | Decided by | default `"any"`; one of `any`, `all`, `count` |
| `required` | number | Approvals needed | default `2`; accepts `{{ }}`; 1–50 |
| `remindEvery` | number | Remind every (hours) | accepts `{{ }}`; 1–720 |
| `escalateAfter` | number | Escalate after (hours) | accepts `{{ }}`; 1–720 |
| `escalateTo` | text | Escalate to | accepts `{{ }}` |

| Output | Type | Notes |
|---|---|---|
| `decision` | `approved` / `rejected` / `expired` |  |
| `by` (optional) | string or null | Who decided; null when it expired. |
| `comment` (optional) | string or null |  |
| `decidedAt` | string | When it was decided or expired. |
| `values` (optional) | object | The approver’s answers to the decision form, by field name; empty without a form or when it expired. |
| `votes` (optional) | list of object | Each approver’s decision, when the rule needs several. |

## AI

### `ai.classify` — Classify

Labels or scores text with a language model on your connection. *(external: dry runs return sample output)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `connection` | connection | Model | required; a `ai` connection ID |
| `input` | textarea | Text | required; accepts `{{ }}` |
| `instructions` | textarea | Instructions | required; accepts `{{ }}` |
| `output` | select | Return | default `"label"`; one of `label`, `score` |
| `labels` | text | Labels |  |

| Output | Type | Notes |
|---|---|---|
| `value` | any | The label, or the score as a number. |
| `reasoning` (optional) | string |  |
| `tokens` | number | Tokens used, for the host’s metering. |

### `ai.summarize` — Summarize

Condenses long text into a short summary. *(external: dry runs return sample output)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `connection` | connection | Model | required; a `ai` connection ID |
| `input` | textarea | Text | required; accepts `{{ }}` |
| `length` | select | Length | default `"sentence"`; one of `sentence`, `paragraph`, `bullets` |

| Output | Type | Notes |
|---|---|---|
| `summary` | string |  |
| `tokens` | number |  |

### `ai.extract` — Extract fields

Pulls structured fields out of free text. The answer is checked against the fields you list. *(external: dry runs return sample output)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `connection` | connection | Model | required; a `ai` connection ID |
| `input` | textarea | Text | required; accepts `{{ }}` |
| `fields` | textarea | Fields | required |

| Output | Type | Notes |
|---|---|---|
| `fields` | object | The extracted values, by the names listed; a missing value is null. |
| `tokens` | number |  |

### `mcp.call` — Call MCP tool

Calls a tool on an MCP server: another app’s or an AI agent’s. Its answer is data. *(external: dry runs return sample output)*

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `connection` | connection | MCP server | required; a `mcp` connection ID |
| `tool` | text | Tool | required |
| `arguments` | code | Arguments | accepts `{{ }}` |

| Output | Type | Notes |
|---|---|---|
| `text` | string | The tool’s text content, joined. |
| `content` | list of object | The tool’s content blocks, as it sent them. |
| `structured` | object or null | The tool’s structured result, when it gives one. |

## Utilities

### `util.set` — Set variable

Stores a value for later steps as {{vars.<name>}}.

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `name` | text | Name | required |
| `value` | text | Value | required; accepts `{{ }}` |

| Output | Type | Notes |
|---|---|---|
| `name` | string |  |
| `value` | any | The stored value, also at {{vars.<name>}}. |

### `util.transform` — Transform data

Builds an object from several mapped values.

Outputs: `out`.

| Setting | Field | Label | Notes |
|---|---|---|---|
| `mapping` | code | Fields | required; accepts `{{ }}` |

| Output | Type | Notes |
|---|---|---|
| `(the output)` | object | The built object, by the names in the mapping. |
