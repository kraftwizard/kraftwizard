/**
 * The Examples page's recipes, by the job they do: a real definition each —
 * the editor draws it read-only and test-runs it in the browser — and the
 * code a backend needs for it. test/examples.test.ts runs every definition
 * through `validate()` and a dry run, and test/docs-samples.test.ts compiles
 * every code sample against the published types.
 */
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import type { CodeLang } from '@kraftwizard/site-kit';
import { SAMPLES, TEMPLATES, templateInput, type SampleId } from './workflows';

export type RecipeFilter = 'sales' | 'approvals' | 'onboarding' | 'events' | 'extend' | 'hosting';

export const FILTERS: Array<{ id: RecipeFilter; label: string }> = [
  { id: 'sales', label: 'Sales and CRM' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'onboarding', label: 'Onboarding' },
  { id: 'events', label: 'Your app’s events' },
  { id: 'extend', label: 'Extending' },
  { id: 'hosting', label: 'Self-hosting' },
];

export interface RecipeCode {
  label: string;
  lang: CodeLang;
  code: string;
}

export interface Recipe {
  id: string;
  title: string;
  summary: string;
  filters: RecipeFilter[];
  /** What the recipe shows, as badges after its job's. */
  shows: string[];
  definition: () => WorkflowDefinition;
  /** The test input its dry runs use. */
  input: unknown;
  code: RecipeCode[];
  /** The playground workflow it is, to open in the builder. */
  sample?: SampleId;
}

const template = (id: string) => {
  const found = TEMPLATES.find((t) => t.id === id);
  if (!found) throw new Error(`No template ${id}`);
  return found;
};

/** Orbit's own event starts it: a won deal books a kick-off ticket and tells the team. */
const dealWon = (): WorkflowDefinition => ({
  id: 'wf_deal_won',
  schemaVersion: 1,
  version: 3,
  name: 'Deal won → kick-off',
  description: 'When a deal is won, book the kick-off and tell the team.',
  nodes: [
    { id: 'event', type: 'trigger.event', name: 'Deal stage changed', settings: { event: 'deal.stageChanged' }, x: 0, y: 0 },
    { id: 'won', type: 'logic.if', name: 'Won?', settings: { logic: 'all', conditions: [{ left: '{{event.payload.to}}', op: 'eq', right: 'Won' }] }, x: 0, y: 130 },
    { id: 'kickoff', type: 'orbit.createTicket', name: 'Book the kick-off', settings: { queue: 'Onboarding', priority: 'Normal', subject: 'Kick-off call: {{event.payload.title}}' }, x: -200, y: 270 },
    {
      id: 'cheer',
      type: 'slack.message',
      name: 'Tell #orbit-wins',
      settings: { connection: 'conn_slack', channel: '#orbit-wins', message: 'Won: *{{event.payload.title}}* ({{event.payload.amount | currency:"EUR"}}). Kick-off ticket {{kickoff.ticketId}}.', unfurl: false },
      x: -200,
      y: 400,
    },
  ],
  edges: [
    { id: 'e1', from: 'event', to: 'won' },
    { id: 'e2', from: 'won', to: 'kickoff', port: 'true' },
    { id: 'e3', from: 'kickoff', to: 'cheer' },
  ],
});

/** A signed webhook from the website's support form opens a ticket with Orbit's own step. */
const supportRequest = (): WorkflowDefinition => ({
  id: 'wf_support_request',
  schemaVersion: 1,
  version: 1,
  name: 'Support request → ticket',
  description: 'The website’s support form opens a ticket in the right queue.',
  nodes: [
    { id: 'request', type: 'trigger.webhook', name: 'Support form', settings: { method: 'POST', path: '/hooks/support', auth: 'hmac' }, x: 0, y: 0 },
    {
      id: 'ticket',
      type: 'orbit.createTicket',
      name: 'Open a ticket',
      settings: { queue: 'Support', priority: 'Normal', subject: '{{request.body.company}} asked for help: {{request.body.message}}' },
      x: 0,
      y: 130,
    },
  ],
  edges: [{ id: 'e1', from: 'request', to: 'ticket' }],
});

export const RECIPES: Recipe[] = [
  {
    id: 'lead-routing',
    title: 'Route new leads',
    summary:
      'The contact form starts the run. Companies of 50 people or more become a deal in the CRM and a message in #sales; the rest get a nurture email, addressed by first name.',
    filters: ['sales'],
    shows: ['Form trigger', 'If / else', 'Create CRM record', 'Slack message', 'Send email'],
    definition: SAMPLES.leadRouting.definition,
    input: SAMPLES.leadRouting.input,
    sample: 'leadRouting',
    code: [
      {
        label: 'server/leads.ts',
        lang: 'tsx',
        code: `import { runtime } from '@/server/automations';

// Your contact form's endpoint, after saving the submission:
export async function onContactForm(accountId: string, submission: { id: string; company: string; fullName: string; workEmail: string; employees: number }) {
  const automation = await db.automations.find(accountId, 'wf_lead_routing');
  await runtime.start(automation.definition, submission, {
    tenantId: accountId,
    // A repeated delivery of the same submission starts nothing new.
    idempotencyKey: submission.id,
  });
}`,
      },
    ],
  },
  {
    id: 'approval-links',
    title: 'Approval with email links',
    summary:
      'Invoices over 1,000 wait for a manager. The approval step sends approve and reject links; approved, rejected and expired after 72 hours each have a branch of their own. The run holds no worker while it waits.',
    filters: ['approvals'],
    shows: ['App event trigger', 'Request approval: 3 outcomes', 'Approve and reject links', 'Expires after 72 h'],
    definition: SAMPLES.invoiceApproval.definition,
    input: SAMPLES.invoiceApproval.input,
    sample: 'invoiceApproval',
    code: [
      {
        label: 'server/automations.ts',
        lang: 'tsx',
        code: `import { createRuntime } from '@kraftwizard/workflow-core';
import { postgresAdapters } from '@kraftwizard/workflow-core/postgres';

export const runtime = createRuntime({
  ...postgresAdapters(pool),
  // Each link opens a page of yours that asks before it decides.
  approvalLink: ({ token, decision }) => \`https://app.example.com/approve?token=\${encodeURIComponent(token)}&decision=\${decision}\`,
  // The only place tokens appear: each approver gets their own links.
  deliverApproval: async ({ to, message, deadline }) => {
    for (const { approver, links } of to) {
      await mailer.send({ to: approver, subject: message ?? 'Your approval is needed', approve: links?.approve, reject: links?.reject, deadline });
    }
  },
});`,
      },
      {
        label: 'app/approve/route.ts',
        lang: 'tsx',
        code: `import { runtime } from '@/server/automations';

// The approval page's form posts here. Mail scanners follow links,
// so opening a link alone never decides.
export async function POST(request: Request) {
  const form = await request.formData();
  const run = await runtime.resumeWait(String(form.get('token')), {
    decision: form.get('decision') === 'rejected' ? 'rejected' : 'approved',
    comment: String(form.get('comment') ?? ''),
  });
  return Response.json({ runId: run.id, status: run.status });
}`,
      },
    ],
  },
  {
    id: 'welcome-email',
    title: 'Welcome email',
    summary: 'When someone signs up, send a welcome email, wait three days, and send a follow-up. The delay holds no worker: the run sleeps in storage until it is due.',
    filters: ['onboarding'],
    shows: ['Form trigger', 'Send email', 'Delay: 3 days'],
    definition: SAMPLES.welcome.definition,
    input: SAMPLES.welcome.input,
    sample: 'welcome',
    code: [
      {
        label: 'server/mail.ts',
        lang: 'tsx',
        code: `import { createRuntime, FatalError, RetryableError } from '@kraftwizard/workflow-core';
import { builtInHandlers, type MailTransport } from '@kraftwizard/workflow-core/steps';
import { postgresAdapters } from '@kraftwizard/workflow-core/postgres';

// Send email hands each message to your transport: the runtime never talks to a mail server.
const mail: MailTransport = {
  async send(message) {
    const res = await fetch('https://mail.example.com/v1/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': message.idempotencyKey },
      body: JSON.stringify({ to: message.to, subject: message.subject, text: message.text, html: message.html }),
    });
    if (res.status === 429 || res.status >= 500) throw new RetryableError(\`The mail API answered \${res.status}\`);
    if (!res.ok) throw new FatalError(\`The mail API refused the message: \${res.status}\`);
    return { messageId: String((await res.json()).id) };
  },
};

export const runtime = createRuntime({
  ...postgresAdapters(pool),
  handlers: builtInHandlers({ mail }),
});`,
      },
    ],
  },
  {
    id: 'host-event',
    title: 'Your app’s event starts a workflow',
    summary:
      'Orbit emits deal.stageChanged whenever a deal moves. Its customers build workflows on it: here, a won deal books a kick-off ticket with Orbit’s own step and posts in #orbit-wins.',
    filters: ['events', 'sales'],
    shows: ['App event trigger', 'registerEvent', 'runtime.emit'],
    definition: dealWon,
    input: {
      type: 'deal.stageChanged',
      payload: { dealId: 'deal_48213', title: 'Northwind Labs — onboarding', from: 'Proposal', to: 'Won', amount: 24000, owner: 'Daniel Okafor' },
      emittedAt: '2026-10-30T09:00:00.000Z',
    },
    code: [
      {
        label: 'server/events.ts',
        lang: 'tsx',
        code: `import { createStepRegistry } from '@kraftwizard/workflow-core';
import { runtime } from '@/server/automations';

// Once, at startup: the event and its payload, which workflows on it read as {{event.payload.to}}.
// Give the same registry to createRuntime and to the editor.
export const registry = createStepRegistry().registerEvent({
  type: 'deal.stageChanged',
  label: 'Deal stage changed',
  payload: {
    type: 'object',
    properties: { dealId: { type: 'string' }, title: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' }, amount: { type: 'number' } },
    required: ['dealId', 'title', 'from', 'to'],
  },
});

// Wherever a deal moves: every active workflow on the event starts.
export async function onDealMoved(accountId: string, deal: { id: string; title: string; stage: string; amount: number }, from: string) {
  await runtime.emit('deal.stageChanged', { dealId: deal.id, title: deal.title, from, to: deal.stage, amount: deal.amount }, {
    tenantId: accountId,
    idempotencyKey: \`\${deal.id}:\${deal.stage}\`,
  });
}`,
      },
    ],
  },
  {
    id: 'custom-step',
    title: 'A custom TypeScript step',
    summary:
      'Orbit adds “Create Orbit ticket” to the library. It has a settings form like any built-in step, runs on Orbit’s server, and retries the way the built-ins do. Here the website’s support form calls it through a signed webhook.',
    filters: ['extend'],
    shows: ['StepManifest', 'Settings as form fields', 'RetryableError', 'Webhook trigger'],
    definition: supportRequest,
    input: { method: 'POST', headers: {}, body: { company: 'Northwind Labs', message: 'The CSV import stops at row 500.' } },
    code: [
      {
        label: 'steps/create-ticket.ts',
        lang: 'tsx',
        code: `import { createStepRegistry, FatalError, RetryableError, type StepHandler, type StepManifest } from '@kraftwizard/workflow-core';

export const createTicket: StepManifest = {
  type: 'orbit.createTicket',
  version: 1,
  label: 'Create Orbit ticket',
  group: 'Actions',
  icon: 'inbox',
  description: 'Opens a ticket in an Orbit support queue.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  // Settings are form fields: the editor draws them with the forms renderer.
  settings: [
    { id: 'queue', name: 'queue', type: 'select', props: { label: 'Queue', required: true, options: ['Support', 'Billing', 'Onboarding'] }, defaultValue: 'Support' },
    { id: 'priority', name: 'priority', type: 'select', props: { label: 'Priority', options: ['Low', 'Normal', 'Urgent'] }, defaultValue: 'Normal' },
    { id: 'subject', name: 'subject', type: 'text', props: { label: 'Subject', required: true }, template: true },
  ],
  // Later steps read it as {{ticket.ticketId}}; dry runs return a sample of it.
  output: { type: 'object', properties: { ticketId: { type: 'string' }, url: { type: 'string' } }, required: ['ticketId', 'url'] },
};

export const registry = createStepRegistry([createTicket]);

// On your server: what the step does. Pass it as handlers: { 'orbit.createTicket': createTicketHandler }.
export const createTicketHandler: StepHandler = async (ctx) => {
  const res = await fetch('https://api.orbit-crm.example/v1/tickets', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'idempotency-key': ctx.idempotencyKey },
    body: JSON.stringify({ queue: ctx.settings.queue, priority: ctx.settings.priority, subject: ctx.settings.subject }),
    signal: ctx.signal,
  });
  if (res.status === 429 || res.status >= 500) throw new RetryableError(\`Orbit answered \${res.status}\`);
  if (!res.ok) throw new FatalError(\`Orbit refused the ticket: \${res.status}\`);
  const ticket = (await res.json()) as { id: string; url: string };
  return { output: { ticketId: ticket.id, url: ticket.url } };
};`,
      },
    ],
  },
  {
    id: 'postgres-worker',
    title: 'A Postgres worker',
    summary:
      'The whole backend: a runtime on Postgres, a worker process, and a Monday-morning digest that fetches last week’s numbers, summarises them and emails the team. No Redis, no other services.',
    filters: ['hosting'],
    shows: ['Schedule trigger', 'Postgres storage and queue', 'Worker process'],
    definition: () => template('tpl_weekly_digest'),
    input: templateInput(template('tpl_weekly_digest')),
    code: [
      {
        label: 'Terminal',
        lang: 'shell',
        code: `docker run -d --name kw-pg -e POSTGRES_PASSWORD=dev -p 5432:5432 postgres:16
export DATABASE_URL=postgres://postgres:dev@localhost:5432/postgres
node worker.js`,
      },
      {
        label: 'worker.ts',
        lang: 'tsx',
        code: `import pg from 'pg';
import { createRuntime } from '@kraftwizard/workflow-core';
import { builtInHandlers } from '@kraftwizard/workflow-core/steps';
import { migrate, postgresAdapters } from '@kraftwizard/workflow-core/postgres';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await migrate(pool); // the runtime's tables, safe to run on every start

const runtime = createRuntime({
  ...postgresAdapters(pool),
  handlers: builtInHandlers({ mail }),
});

// Activating a version turns its schedule on: each tick starts one run, however many workers.
const digest = await db.automations.find('acme', 'wf_weekly_digest');
await runtime.activate(digest.definition, { tenantId: 'acme' });

const workers = runtime.work({ concurrency: 10 });
process.on('SIGTERM', () => void workers.stop()); // finishes or releases the steps it holds`,
      },
    ],
  },
];
