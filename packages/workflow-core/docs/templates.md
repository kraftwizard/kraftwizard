# Templates

Eight example workflows, as definitions in the current format, ready to offer
your users as templates or to copy as starting points. They're in
[`templates/`](../templates/), one JSON file each.

| File | Trigger | What it does | Steps it uses |
|---|---|---|---|
| [`templates/lead-routing.json`](../templates/lead-routing.json) | Form submitted | Creates a CRM deal and tells #sales about companies of 50 or more; sends the rest a nurture email | If / else, Create CRM record, Slack message, Send email |
| [`templates/welcome-email.json`](../templates/welcome-email.json) | Form submitted | Welcome email, then a follow-up three days later | Send email, Delay |
| [`templates/invoice-approval.json`](../templates/invoice-approval.json) | App event `invoice.submitted` | Invoices over 1,000 need a manager's approval before they're marked approved; rejected and expired requests are followed up | If / else, Request approval, HTTP request, Send email, Slack message |
| [`templates/weekly-digest.json`](../templates/weekly-digest.json) | Schedule, Mondays 9:00 Europe/London | Fetches last week's numbers, summarises them, emails the team | HTTP request, Summarize, Send email |
| [`templates/webhook-to-slack.json`](../templates/webhook-to-slack.json) | Webhook (HMAC-signed) | Posts failed deploys to #deploys | Filter, Slack message |
| [`templates/ai-triage.json`](../templates/ai-triage.json) | Email received | Classifies support email as billing, bug or question, and creates a task, alerts engineering or replies | Classify, Switch, Create task, Slack message, Send email |
| [`templates/record-to-task.json`](../templates/record-to-task.json) | Record changed (CRM deal updated) | When a deal moves to Won, creates a kick-off task due in three days | Filter, Create task |
| [`templates/form-to-sheet.json`](../templates/form-to-sheet.json) | Form submitted | Adds a row per registration to a spreadsheet, then confirms by email | Add row, Send email |

## What a host fills in

The templates validate with no issues as they are. They hold placeholder
values where a real workflow needs your users' own:

| Value | In | Replace with |
|---|---|---|
| `conn_crm`, `conn_slack`, `conn_ai`, `conn_tasks`, `conn_sheets`, `conn_billing`, `conn_reports` | `connection` settings | The ID of one of the user's app connections of the right kind, from your credentials store. |
| `contact-sales`, `signup`, `event-registration` | `trigger.form` → `form` | One of the user's forms (the editor's `forms` data source). |
| `invoice.submitted` | `trigger.event` → `event` | An app event your product emits. |
| `#sales`, `#finance`, `#deploys`, `#support-eng` | `slack.message` → `channel` | A channel in the user's workspace. |
| `*.example.com` URLs and `@example.com` addresses | HTTP URLs, email recipients, the inbound address | The user's own. The weekly digest reads its recipient from `{{env.DIGEST_TO}}`, a constant you pass to the runtime as `env`. |
| `id` (`tpl_…`) | The workflow | A new workflow ID when the user creates one from the template. |

None of them reads a secret: they reach outside services through connections.
A template of your own that needs one uses it whole, as `{{secrets.NAME}}`;
`validate()` refuses anything worked out from a secret (`secret.use`), since
redaction couldn't find it in the run.

A template run with a connection ID that doesn't exist fails at that step with
`connection.missing`, so check the IDs when the user saves.

`meta.template` holds a `category` for grouping and an `input` — a sample
trigger input, used for dry runs. `meta` is kept as-is through every load and
save, so it's safe to leave or replace.

## Offering them in the editor

```tsx
import { readFileSync, readdirSync } from 'node:fs';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';

// On your server, or at build time: read the files you want to offer.
const dir = 'node_modules/@kraftwizard/workflow-core/templates';
const templates: WorkflowDefinition[] = readdirSync(dir).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));

export const Editor = () => <WorkflowBuilder definition={definition} templates={templates} />;
```

The editor's Templates panel lists them; templates using steps outside the
user's `allowedSteps` are left out.

The templates ship in the package, at
`node_modules/@kraftwizard/workflow-core/templates/*.json`.

## How they're checked

A test in the package's source, `src/docs-examples.test.ts`, checks every file
in `templates/` on every test run:

- it's in the current format (`schemaVersion: 1`, and `migrate()` changes
  nothing);
- `validate()` returns no errors and no warnings;
- a dry run with its `meta.template.input` (`runtime.test`) succeeds, steps
  that call outside services returning sample output;
- it's listed in the table above.

Add a template by adding a JSON file and a row here; the test picks it up.
