import Link from 'next/link';
import { BUILT_IN_STEPS, DEFAULT_LIMITS } from '@kraftwizard/workflow-core';
import { CodeBlock, Icon, ScrollArea } from '@kraftwizard/site-kit';

/**
 * The docs, as the design prototype lays them out (internal/prototypes/
 * kraftwizard/workflow-docs.html), written from the packages' own docs and
 * spec (packages/workflow-core/docs, spec/, the READMEs). Each `<section>` is
 * one entry in the sidebar, grouped by `data-group`; its `<h3>`s are the
 * on-page contents.
 *
 * Every TypeScript sample here is compiled against the packages by
 * test/docs-samples.test.ts, and every JSON definition is validated: keep
 * `lang` and `label` before `code`. Counts and limits come from the packages.
 */

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="kws-note">
      <Icon name="info" />
      <p>{children}</p>
    </div>
  );
}

const MIB = 1024 * 1024;
const size = (bytes: number) => (bytes >= MIB ? `${Math.round(bytes / MIB)} MB` : bytes >= 1000 * 1000 ? `${bytes / 1e6} MB` : `${Math.round(bytes / 1024)} KB`);
const days = (seconds: number) => `${Math.round(seconds / 86_400)} days`;
const L = DEFAULT_LIMITS;

export function DocsSections() {
  return (
    <>
{/* ======================= Getting started ======================= */}
<section id="install" data-group="Getting started"><h2>Install</h2>
<p className="kws-lead">Workflow is two packages. The runtime runs workflows in your backend and is free. The builder is the visual editor your users work in, and needs a licence.</p>
<ScrollArea className="kws-table-wrap" label="Packages"><table className="kws-table"><thead><tr><th>Package</th><th>What it is</th><th>Licence</th></tr></thead><tbody>
<tr><td><code>@kraftwizard/workflow-core</code></td><td>The format, <code>migrate()</code> and <code>validate()</code>, the runtime, {BUILT_IN_STEPS.length} built-in steps, the Postgres adapters and test helpers</td><td><span className="kws-pill is-mit">MIT</span></td></tr>
<tr><td><code>@kraftwizard/workflow-builder</code></td><td>The editor, the run list and the run inspector, for React 18 and 19, and as custom elements</td><td><span className="kws-pill is-paid">Licensed</span></td></tr>
</tbody></table></ScrollArea>
<CodeBlock lang="shell" label="Terminal" code={`npm install @kraftwizard/workflow-core @kraftwizard/workflow-builder @kraftwizard/forms-core`} />
<p>Self-hosting needs Node 22 or later and Postgres. Nothing else: no Redis, no KraftWizard account, no network calls to us. The editor’s settings panels use the MIT forms renderer, so you don’t need a Forms licence.</p>
<Note>The runtime never checks a licence. If you stop paying for the builder, every workflow keeps running.</Note>
</section>

<section id="quickstart" data-group="Getting started"><h2>Run a form-triggered workflow</h2>
<p>A workflow is a JSON definition. Your app stores it; the runtime runs it. This is the smallest complete setup: a runtime on Postgres, a run started when a form is submitted, and a worker.</p>
<h3>1. Create the runtime</h3>
<CodeBlock lang="tsx" label="server/automations.ts" code={`import pg from 'pg';
import { createRuntime } from '@kraftwizard/workflow-core';
import { builtInHandlers } from '@kraftwizard/workflow-core/steps';
import { migrate, postgresAdapters } from '@kraftwizard/workflow-core/postgres';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await migrate(pool); // the runtime's tables; safe to run on every start

export const runtime = createRuntime({
  ...postgresAdapters(pool), // runs, events and the job queue, saved together
  credentials, // each tenant's secrets and app connections
  handlers: builtInHandlers({ mail }), // HTTP, Slack and AI; email through your transport
});`} />
<h3>2. Start a run when a form is submitted</h3>
<CodeBlock lang="tsx" label="server/forms.ts" code={`import { runtime } from '@/server/automations';

export async function onFormSubmitted(accountId: string, submission: { id: string } & Record<string, unknown>) {
  const automation = await db.automations.find(accountId, 'wf_lead_routing');
  await runtime.start(automation.definition, submission, {
    tenantId: accountId,
    idempotencyKey: submission.id, // a repeated delivery starts nothing new
  });
}`} />
<h3>3. Run a worker</h3>
<CodeBlock lang="tsx" label="server/worker.ts" code={`import { runtime } from '@/server/automations';

const workers = runtime.work({ concurrency: 10 }); // leases jobs, fires schedules, keeps steps alive
process.on('SIGTERM', () => void workers.stop()); // finishes or releases the steps it holds`} />
<p>The submission is the trigger’s output, so every step reads it by the trigger’s ID: <code>{'{{form.workEmail}}'}</code>. Open <Link href="/examples#lead-routing">the lead routing example</Link> to test-run this workflow in the browser.</p>
</section>

<section id="embed" data-group="Getting started"><h2>Embed the builder</h2>
<p>The builder is a component, not an app. You give it a definition and callbacks; it stores nothing and calls no server of its own.</p>
<CodeBlock lang="tsx" label="app/automations/[id]/editor.tsx" code={`'use client';
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import '@kraftwizard/workflow-builder/styles.css';

export function AutomationEditor({ automation, steps, isAdmin }: { automation: { id: string; definition: WorkflowDefinition; revision: number }; steps: string[] | null; isAdmin: boolean }) {
  const api = \`/api/automations/\${automation.id}\`;
  return (
    <WorkflowBuilder
      licenseKey={process.env.NEXT_PUBLIC_KRAFTWIZARD_LICENSE}
      definition={automation.definition}
      revision={automation.revision}
      chrome="full"
      allowedSteps={steps}
      permissions={{ edit: true, test: true, publish: isAdmin, actOnRuns: isAdmin }}
      onSave={(definition, { baseRevision, force }) => send(\`\${api}/draft\`, { definition, baseRevision, force })}
      onPublish={(definition, { note }) => send(\`\${api}/publish\`, { definition, note })}
    />
  );
}

async function send(url: string, body: unknown): Promise<{ revision?: number; version?: number }> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  // Someone else saved first: the editor shows their version and asks.
  if (res.status === 409) throw { conflict: true, ...(await res.json()) };
  if (!res.ok) throw new Error(\`Saving failed: \${res.status}\`);
  return res.json();
}`} />
<p>Everything is optional. Leave a prop out and that part of the editor isn’t there: no <code>onPublish</code>, no Publish button; no <code>versions</code>, no Versions panel. <code>definition</code> is read on mount; replace it later with the handle’s <code>setDefinition()</code>. The full list is in <a href="#api-builder">the builder API</a>, and the <Link href="/builder">full-screen builder</Link> on this site is the real editor to try them on.</p>
<p>Not on React? <code>@kraftwizard/workflow-builder/element</code> defines the editor, the run list and the run inspector as custom elements — <code>{'<kw-workflow-builder>'}</code>, <code>{'<kw-run-list>'}</code> and <code>{'<kw-run-inspector>'}</code> — with the same props, for Vue, Angular or plain JavaScript.</p>
</section>

{/* ======================= Guides ======================= */}
<section id="adapters" data-group="Guides"><h2>The four adapters, with Postgres</h2>
<p>The runtime runs one step at a time and saves the run after every step, so a run survives restarts and a waiting run holds no worker. Everything it touches goes through four adapters.</p>
<ScrollArea className="kws-table-wrap" label="The four adapters, with Postgres"><table className="kws-table"><thead><tr><th>Adapter</th><th>Does</th><th>In the box</th></tr></thead><tbody>
<tr><td>Storage</td><td>Runs, their steps, events, waits, schedules and activations</td><td><code>postgresAdapters(pool)</code>; <code>MemoryStorage</code> for development</td></tr>
<tr><td>Queue</td><td>Jobs to run: steps, retries, delays and timeouts</td><td><code>postgresAdapters(pool)</code>; <code>MemoryQueue</code> for development</td></tr>
<tr><td>Credentials</td><td>A tenant’s secrets and app connections, when a step needs them</td><td>Yours: <code>secret(tenantId, name)</code> and <code>connection(tenantId, id)</code></td></tr>
<tr><td>Step handlers</td><td>What steps that call outside services do</td><td><code>builtInHandlers({'{ mail }'})</code>, plus your own steps’ handlers</td></tr>
</tbody></table></ScrollArea>
<h3>In development</h3>
<CodeBlock lang="tsx" label="server/dev-runtime.ts" code={`import { createRuntime, MemoryQueue, MemoryStorage } from '@kraftwizard/workflow-core';

// Everything in memory, nothing to install: runs are gone when the process stops.
export const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue() });

const run = await runtime.start(definition, submission, { tenantId: 'acme' });
await runtime.drain(); // run the due jobs now; in production a worker does it
console.log((await runtime.get('acme', run.id))?.status);`} />
<h3>Postgres</h3>
<p><code>migrate(pool)</code> creates and migrates the runtime’s tables, in a schema of their own — <code>kraftwizard</code>, unless you name another. <code>postgresAdapters(pool)</code> returns the storage and the queue linked as a transactional outbox: every save writes the jobs it queues in the same transaction, so a crash between the two can’t strand a run.</p>
<h3>Delivery and durability</h3>
<ul>
<li>Each step’s result is saved before the next step starts. A step that finished never runs again, even after a crash.</li>
<li>Steps run at least once: if a worker dies after the work but before the save, the step runs again. Steps with side effects pass <code>ctx.idempotencyKey</code> on — <code>{'<runId>:<stepId>'}</code>, the same on every attempt.</li>
<li>Leases keep two workers off the same job, and a worker keeps its lease alive while a step runs. On <code>stop()</code> a worker finishes or releases what it holds.</li>
<li><code>tenantConcurrency</code> queues fairly, so one tenant’s backlog doesn’t hold up the others; <code>workflowConcurrency</code> caps a single workflow.</li>
</ul>
<h3>Writing your own adapter</h3>
<p>Each adapter is a typed interface. <code>@kraftwizard/workflow-core/testing</code> ships the conformance suites the built-in adapters pass; yours must pass the same ones.</p>
<CodeBlock lang="tsx" label="adapters.test.ts" code={`import { describe, expect, it } from 'vitest';
import { describeQueueConformance, describeStorageConformance } from '@kraftwizard/workflow-core/testing';

describeStorageConformance('our storage', (clock) => ourStorage(clock), { describe, it, expect: expect as never });
describeQueueConformance('our queue', (clock) => ourQueue(clock), { describe, it, expect: expect as never });`} />
</section>

<section id="custom-steps" data-group="Guides"><h2>Custom steps and connectors</h2>
<p>Your own steps appear in the library like the built-ins. A step is a manifest — data, shared by the editor and the runtime — and a handler that only your server has.</p>
<CodeBlock lang="tsx" label="steps/create-ticket.ts" code={`import { createStepRegistry, FatalError, RetryableError, type StepHandler, type StepManifest } from '@kraftwizard/workflow-core';

export const createTicket: StepManifest = {
  type: 'orbit.createTicket',
  version: 1,
  label: 'Create Orbit ticket',
  group: 'Actions',
  icon: 'inbox',
  description: 'Opens a ticket in an Orbit support queue.',
  ports: [{ id: 'out', label: '' }],
  external: true, // calls something outside: dry runs return sample output
  settings: [
    // Form fields, drawn by the MIT forms renderer.
    { id: 'queue', name: 'queue', type: 'select', props: { label: 'Queue', required: true, options: ['Support', 'Billing'] }, defaultValue: 'Support' },
    { id: 'subject', name: 'subject', type: 'text', props: { label: 'Subject', required: true }, template: true },
  ],
  output: { type: 'object', properties: { ticketId: { type: 'string' } }, required: ['ticketId'] },
};

// The editor and the runtime both get this registry.
export const registry = createStepRegistry([createTicket]);

// Only on your server: createRuntime({ registry, handlers: { 'orbit.createTicket': createTicketHandler } }).
export const createTicketHandler: StepHandler = async (ctx) => {
  const res = await fetch('https://api.orbit-crm.example/v1/tickets', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'idempotency-key': ctx.idempotencyKey },
    body: JSON.stringify({ queue: ctx.settings.queue, subject: ctx.settings.subject }),
    signal: ctx.signal,
  });
  if (res.status === 429 || res.status >= 500) throw new RetryableError(\`Orbit answered \${res.status}\`);
  if (!res.ok) throw new FatalError(\`Orbit refused the ticket: \${res.status}\`);
  return { output: { ticketId: ((await res.json()) as { id: string }).id } };
};`} />
<h3>What a handler receives</h3>
<ScrollArea className="kws-table-wrap" label="What a handler receives"><table className="kws-table"><thead><tr><th>Field</th><th>What it is</th></tr></thead><tbody>
<tr><td><code>ctx.settings</code>, <code>ctx.raw</code></td><td>The settings with every template rendered and coerced to its field’s type, and as written</td></tr>
<tr><td><code>ctx.render(template)</code>, <code>ctx.value(template)</code></td><td>Render a template against this run’s data, as text or as a value</td></tr>
<tr><td><code>ctx.secret(name)</code>, <code>ctx.connection(id)</code></td><td>A secret or app connection of this run’s tenant only; a secret is redacted wherever it appears later</td></tr>
<tr><td><code>ctx.idempotencyKey</code></td><td><code>{'<runId>:<stepId>'}</code>, with the item’s index inside a For each; the same on every attempt</td></tr>
<tr><td><code>ctx.attempt</code>, <code>ctx.signal</code></td><td>The attempt number, and an <code>AbortSignal</code> for the step’s timeout or the run’s cancellation</td></tr>
<tr><td><code>ctx.dry</code>, <code>ctx.mode</code></td><td>Whether this is a dry run, and <code>production</code> or <code>test</code></td></tr>
<tr><td><code>ctx.log</code>, <code>ctx.env</code></td><td>A logger whose output is redacted, and the host’s constants</td></tr>
</tbody></table></ScrollArea>
<p>Throw <code>RetryableError</code> for a failure worth another try and <code>FatalError</code> for one that isn’t; anything else is retried.</p>
<h3>Your own events</h3>
<CodeBlock lang="tsx" label="server/events.ts" code={`import { createStepRegistry } from '@kraftwizard/workflow-core';
import { runtime } from '@/server/automations';

// Once, at startup: the event and its payload, which workflows read as {{event.payload.to}}.
export const registry = createStepRegistry().registerEvent({
  type: 'deal.stageChanged',
  label: 'Deal stage changed',
  payload: { type: 'object', properties: { dealId: { type: 'string' }, to: { type: 'string' } }, required: ['dealId', 'to'] },
});

// Later, wherever your app moves a deal: active workflows on the event start,
// and runs waiting for it continue.
export const onDealMoved = (accountId: string, dealId: string, to: string) =>
  runtime.emit('deal.stageChanged', { dealId, to }, { tenantId: accountId, idempotencyKey: \`\${dealId}:\${to}\` });`} />
<p>Registered events show in the App event trigger and in Wait for event, with their payload in the variable picker. A payload that doesn’t fit the event’s schema is refused.</p>
<h3>Connections</h3>
<p>Definitions hold connection IDs, never secrets. The editor lists a tenant’s connections through your <code>connections</code> adapter and asks you for a new one through <code>onRequestConnection</code> — your own sign-in flow — or its own New connection dialog, whose values go to <code>connections.create</code>. The runtime gets the credentials from your credentials adapter when a step runs. CRM, spreadsheet and task steps run through a connector partner (<code>@kraftwizard/workflow-core/partners</code>).</p>
</section>

<section id="syntax" data-group="Guides"><h2>The {'{{ }}'} syntax and pipes</h2>
<p>Every text setting can include expressions inside <code>{'{{ }}'}</code>. Conditions use the same language. There is no <code>eval</code>: expressions run through an interpreter that only knows its own operators and an allowlist of functions.</p>
<CodeBlock lang="text" label="Examples" code={`{{form.workEmail}}
{{form.workEmail | domain}}
{{form.company | default:"—"}}
{{form.goals | join:", "}}
{{ form.employees >= 50 && contains(form.company, "Labs") }}`} />
<h3>What you can refer to</h3>
<ScrollArea className="kws-table-wrap" label="What you can refer to"><table className="kws-table"><thead><tr><th>Name</th><th>What it holds</th></tr></thead><tbody>
<tr><td><code>{'<stepId>'}</code></td><td>The output of a step that always or may run before this one, e.g. <code>{'{{deal.url}}'}</code>. The trigger’s ID holds the run’s input.</td></tr>
<tr><td><code>vars</code></td><td>Values stored by Set variable</td></tr>
<tr><td><code>run</code></td><td><code>id</code>, <code>startedAt</code>, <code>version</code> and <code>mode</code></td></tr>
<tr><td><code>env</code></td><td>Constants your app passes to the runtime</td></tr>
<tr><td><code>secrets</code></td><td>The tenant’s secrets. Used whole, in settings; redacted from every output, log, event and error.</td></tr>
<tr><td><code>item</code>, <code>index</code></td><td>The current item and its position, inside a For each</td></tr>
</tbody></table></ScrollArea>
<h3>Pipes</h3>
<ScrollArea className="kws-table-wrap" label="Pipes"><table className="kws-table"><thead><tr><th>Pipe</th><th>Returns</th></tr></thead><tbody>
<tr><td><code>lower</code>, <code>upper</code>, <code>trim</code></td><td>The text lower-cased, upper-cased or trimmed</td></tr>
<tr><td><code>first</code></td><td>The first word of text, or the first item of a list</td></tr>
<tr><td><code>domain</code></td><td>The domain of an email address or URL</td></tr>
<tr><td><code>default:value</code></td><td><code>value</code> when the input is empty</td></tr>
<tr><td><code>round:places</code>, <code>number</code></td><td>The number rounded, or the input as a number</td></tr>
<tr><td><code>currency:&quot;EUR&quot;</code></td><td>The number formatted as money</td></tr>
<tr><td><code>count</code>, <code>join:&quot;, &quot;</code></td><td>A list’s length, or its items as text</td></tr>
<tr><td><code>json</code></td><td>The value as JSON</td></tr>
</tbody></table></ScrollArea>
<h3>Functions</h3>
<p>The shared vocabulary of <code>@kraftwizard/expressions</code> — <code>abs</code>, <code>round</code>, <code>min</code>, <code>max</code>, <code>sum</code>, <code>avg</code>, <code>concat</code>, <code>upper</code>, <code>lower</code>, <code>trim</code>, <code>len</code>, <code>substring</code>, <code>replace</code>, <code>split</code>, <code>join</code>, <code>contains</code>, <code>startsWith</code>, <code>endsWith</code>, <code>ifElse</code>, <code>isEmpty</code>, <code>coalesce</code>, <code>toNumber</code>, <code>formatCurrency</code>, <code>now</code>, <code>today</code>, <code>daysBetween</code> and the rest — plus <code>domain()</code>. An unknown function or pipe is an error when the definition is validated, not when it runs.</p>
<p>Every evaluation has a budget — 256 levels of nesting, 10,000 syntax nodes, 100 ms — so no expression can hang a worker.</p>
</section>

<section id="approvals" data-group="Guides"><h2>Approvals and resume links</h2>
<p>Request approval pauses a run until someone decides. It has one branch per outcome: <strong>Approved</strong>, <strong>Rejected</strong> and <strong>Expired</strong>, when the timeout passes first. A waiting run holds no worker or connection.</p>
<h3>Deciding</h3>
<p>The runtime hands you each approver’s single-use token through <code>deliverApproval</code> — the only place tokens appear — and builds approve and reject links with your <code>approvalLink</code>. Your app shows the request wherever people work and continues the run with <code>resumeWait(token, …)</code>, or with <code>decide(tenantId, runId, decision)</code> from your own screen.</p>
<CodeBlock lang="tsx" label="server/approvals.ts" code={`import { createRuntime } from '@kraftwizard/workflow-core';
import { postgresAdapters } from '@kraftwizard/workflow-core/postgres';

export const runtime = createRuntime({
  ...postgresAdapters(pool),
  // Each link opens a page of yours that asks before it decides.
  approvalLink: ({ token, decision }) => \`https://app.example.com/approve?token=\${encodeURIComponent(token)}&decision=\${decision}\`,
  deliverApproval: async ({ to, message, deadline }) => {
    for (const { approver, links } of to) await mailer.send({ to: approver, subject: message ?? 'Your approval is needed', approve: links?.approve, reject: links?.reject, deadline });
  },
});

// The approval page's form, when the person confirms:
export const confirm = (token: string, decision: 'approved' | 'rejected', comment: string) => runtime.resumeWait(token, { decision, comment });`} />
<h3>Resume tokens</h3>
<ul>
<li>Random, single use and stored only as a hash; a token expires with its request.</li>
<li>Resuming twice, or racing the deadline, continues the run exactly once.</li>
<li>Links should open a confirmation page rather than decide on a click, because mail scanners follow links.</li>
</ul>
<Note>In test runs nothing waits: the tester picks the outcome, and the run takes that branch at once.</Note>
<p>Wait for event works the same way, with <strong>Received</strong> and <strong>Timed out</strong> branches. An approval can also have a decision form, several approvers with a rule, reminders and escalation.</p>
</section>

<section id="testing" data-group="Guides"><h2>Test runs</h2>
<p>People test a workflow from the editor without publishing it. A test run is marked as one, wherever it runs.</p>
<ScrollArea className="kws-table-wrap" label="Test runs"><table className="kws-table"><thead><tr><th></th><th>Dry run (the default)</th><th>Live test run</th></tr></thead><tbody>
<tr><td>Where it runs</td><td>In the browser, on the runtime with in-memory adapters</td><td>On your backend, with <code>runtime.test(…, {'{ testMode: \'live\' }'})</code></td></tr>
<tr><td>Logic and mapping</td><td>Run for real</td><td>Run for real</td></tr>
<tr><td>Email, Slack, HTTP, CRMs</td><td>Return sample output; nothing is sent</td><td>Really sent</td></tr>
<tr><td>How to turn it on</td><td>Always there</td><td>Pass <code>onTestRun</code>; switch off with <code>{'features: { liveTestRuns: false }'}</code></td></tr>
</tbody></table></ScrollArea>
<CodeBlock lang="tsx" label="app/api/test-runs/route.ts" code={`import type { TestRunRequest } from '@kraftwizard/workflow-builder';
import { runtime } from '@/server/automations';

// The editor's onTestRun posts here; the run's events stream back as they happen.
export async function POST(request: Request) {
  const { definition, input, outcomes, pins, breakpoints } = (await request.json()) as TestRunRequest;
  const stream = new TransformStream<string, string>();
  const out = stream.writable.getWriter();
  const send = (event: string, data: unknown) => void out.write(\`event: \${event}\\ndata: \${JSON.stringify(data)}\\n\\n\`);
  void runtime
    .test(definition, input, { tenantId: 'acme', testMode: 'live', outcomes, pins, breakpoints, onEvent: (e) => send('run-event', e) })
    .then((run) => send('end', run))
    .finally(() => out.close());
  return new Response(stream.readable.pipeThrough(new TextEncoderStream()), { headers: { 'content-type': 'text/event-stream' } });
}`} />
<h3>What testers can do</h3>
<ul>
<li>Test one step on its own, against the earlier steps’ pinned, last-run or sample output.</li>
<li>Pin a step’s output, so later steps test without calling it again.</li>
<li>Edit the test input — you hear about it through <code>onSampleInputChange</code> — and pick outcomes for approvals and waits.</li>
<li>Pause before chosen steps, and save test cases that must pass before publishing (<code>requireTestCases</code>).</li>
<li>Load a real run’s input from the run inspector with “Test with this input”.</li>
</ul>
<p>For your own tests, <code>@kraftwizard/workflow-core/testing</code> has a test runtime with a fake clock, so a workflow with a three-day delay tests in milliseconds.</p>
<CodeBlock lang="tsx" label="workflows.test.ts" code={`import { expect, it } from 'vitest';
import { createTestRuntime } from '@kraftwizard/workflow-core/testing';

it('runs the welcome email to the end', async () => {
  const h = createTestRuntime();
  const run = await h.runtime.start(definition, { fullName: 'Ada Lovelace', email: 'ada@example.com' }, { tenantId: 't1' });
  await h.settle(); // runs every job, moving the fake clock past delays
  expect((await h.runtime.get('t1', run.id))?.status).toBe('succeeded');
});`} />
</section>

<section id="theming" data-group="Guides"><h2>Theming and languages</h2>
<h3>Theme</h3>
<p>Every colour, radius and font comes from a <code>--kw-*</code> custom property on the editor’s root, <code>.kw-root</code>. Pass <code>theme</code> — <code>&apos;inherit&apos;</code>, the default, follows your page — and your <code>accent</code>; focus rings, selection and buttons follow it. Every rule is scoped to <code>.kw-root</code>, so nothing leaks into your app.</p>
<CodeBlock lang="css" label="styles.css" code={`/* <WorkflowBuilder className="automation-editor" … /> */
.kw-root.automation-editor {
  --kw-font-ui: "Inter", system-ui, sans-serif;
  --kw-r-md: 6px;
}`} />
<h3>Languages and your own words</h3>
<p>Every string, screen-reader labels and step names included, comes from a messages dictionary. English and Spanish load with the editor; French, German, Brazilian Portuguese, Arabic and Hebrew are draft packs you import and pass as <code>messages</code>. Any string can be replaced, the word “workflow” included; a key that isn’t the editor’s is a type error.</p>
<CodeBlock lang="tsx" label="Editor.tsx" code={`import { WorkflowBuilder } from '@kraftwizard/workflow-builder';

export const Editor = () => (
  <WorkflowBuilder
    definition={definition}
    locale="es"
    messages={{ 'term.workflow': 'automatización', 'term.workflows': 'automatizaciones' }}
  />
);`} />
</section>

<section id="tenancy" data-group="Guides"><h2>Multi-tenancy and the step allowlist</h2>
<p>Every runtime call and every adapter call carries a tenant ID, and the built-in adapters scope every query by it. One tenant can’t read, resume, retry or cancel another’s runs.</p>
<h3>Which steps each tenant gets</h3>
<p>Give the editor and the runtime the same list. The editor hides other steps, refuses pasted or imported ones and flags any already in a workflow; the runtime checks the list when a run starts, so the editor is never trusted.</p>
<CodeBlock lang="tsx" label="server/plans.ts" code={`import { createRuntime } from '@kraftwizard/workflow-core';
import { postgresAdapters } from '@kraftwizard/workflow-core/postgres';

// Step types or whole groups, by plan; null means every step.
export const PLAN_STEPS: Record<string, string[] | null> = {
  starter: ['Triggers', 'Logic', 'Utilities', 'email.send', 'slack.message'],
  pro: null,
};

// The editor gets PLAN_STEPS[account.plan] as allowedSteps; the runtime checks it again.
export const runtime = createRuntime({
  ...postgresAdapters(pool),
  allowedSteps: () => PLAN_STEPS[account.plan],
});`} />
<p>For rules a list can’t express, such as “one approval step on Free”, pass <code>validate(definition)</code>; its issues join the editor’s own and block publishing.</p>
<h3>Permissions, secrets and personal data</h3>
<ul>
<li><code>{'permissions: { edit, test, publish, actOnRuns, viewRuns }'}</code> hides what a person may not do. Enforce the same rules on your server.</li>
<li>Secrets come from your credentials adapter when a step runs and are redacted by construction: from runs, events, logs, errors and exports.</li>
<li><code>{'sensitive: [\'form.phone\']'}</code> masks data in the editor and the inspector; the runtime’s <code>dontStore</code> keeps such values only as a hash once a run ends.</li>
<li><code>beforeStart</code> can refuse a run with a <code>QuotaError</code>, knowing what started it.</li>
</ul>
</section>

<section id="licence" data-group="Guides"><h2>Licence keys</h2>
<p>The builder checks its licence key offline, against a P-256 signature and the public key in the package. It never calls home.</p>
<ul>
<li>Without a key, everything works. A small “Unlicensed · evaluation” badge shows, and only away from <code>localhost</code>.</li>
<li>A missing, expired or wrong key never breaks a build or turns anything off.</li>
<li>A licensed editor shows no KraftWizard marks. React Flow’s small attribution link stays, as React Flow’s MIT licence asks.</li>
<li>A Workflow or Suite key unlocks it; a Forms-only key doesn’t.</li>
<li>A key lists its domains, each exactly: there is no wildcard. A key for <code>acme.com</code> covers <code>app.acme.com</code> only when it was issued with subdomains.</li>
<li>Preview deployments are covered when the key lists their project, and don’t count against the domains: <code>acme.vercel.app</code> covers <code>acme-git-main-team.vercel.app</code>, <code>acme.netlify.app</code> covers <code>deploy-preview-42--acme.netlify.app</code>, and <code>acme.pages.dev</code> covers <code>abc123.acme.pages.dev</code>.</li>
<li>A licence covers, for good, the versions released while its updates last. A version released after them stays licensed, with no badge: the browser console says once to renew for updates.</li>
</ul>
<CodeBlock lang="tsx" label="Editor.tsx" code={`import { WorkflowBuilder } from '@kraftwizard/workflow-builder';

export const Editor = () => <WorkflowBuilder licenseKey={process.env.NEXT_PUBLIC_KRAFTWIZARD_LICENSE} definition={definition} />;`} />
</section>

<section id="csp" data-group="Guides"><h2>Strict Content Security Policy</h2>
<p>Nothing in a workflow definition can become code: neither package uses <code>eval</code>, <code>new Function</code> or <code>vm</code>, and the linter fails the build if one appears. The editor and its test runs work on a page without <code>&apos;unsafe-eval&apos;</code> — this site sends the policy below.</p>
<CodeBlock lang="text" label="Content-Security-Policy" code={`default-src 'self';
script-src 'self' 'unsafe-inline';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
font-src 'self';
connect-src 'self';
object-src 'none';
frame-ancestors 'none'`} />
<p>The inline allowances are for Next.js’s prerendered pages. The editor only makes the requests you make in your callbacks. The runtime only makes the requests its steps make, and the HTTP and connector steps can’t reach private or cloud-metadata addresses.</p>
</section>

<section id="limits" data-group="Guides"><h2>Limits</h2>
<p>Every limit has a default and a typed error, and can be changed for every tenant or per tenant with the runtime’s <code>limits</code> option.</p>
<ScrollArea className="kws-table-wrap" label="Limits"><table className="kws-table"><thead><tr><th>Limit</th><th>Default</th></tr></thead><tbody>
<tr><td>Trigger payload (a webhook body or a submission)</td><td>{size(L.payloadBytes)}</td></tr>
<tr><td>Step output kept inline in the run</td><td>{size(L.inlineOutputBytes)}; larger outputs are stored by reference</td></tr>
<tr><td>Step output stored by reference</td><td>{size(L.outputBytes)}</td></tr>
<tr><td>Steps run per run</td><td>{L.stepsPerRun.toLocaleString('en-US')}</td></tr>
<tr><td>Items per For each</td><td>{L.loopItems.toLocaleString('en-US')}</td></tr>
<tr><td>Active run time</td><td>{L.activeSeconds / 60} minutes</td></tr>
<tr><td>Total run time, waits included</td><td>{days(L.totalSeconds)}</td></tr>
<tr><td>Longest single delay, wait or approval</td><td>{days(L.waitSeconds)}</td></tr>
<tr><td>A step’s timeout</td><td>{L.stepTimeoutSeconds} s</td></tr>
<tr><td>HTTP request timeout</td><td>{L.httpTimeoutSeconds} s by default, {L.httpMaxTimeoutSeconds / 60} minutes at most</td></tr>
<tr><td>HTTP response body</td><td>{size(L.httpResponseBytes)}</td></tr>
<tr><td>Webhook timestamp tolerance</td><td>{L.webhookToleranceSeconds} s</td></tr>
<tr><td>Retries</td><td>{L.retries}, with exponential backoff and jitter</td></tr>
<tr><td>Run workflow nesting</td><td>{L.subworkflowDepth} levels</td></tr>
<tr><td>Definition size</td><td>{size(L.definitionBytes)}</td></tr>
</tbody></table></ScrollArea>
<p>A run over its active time or total time ends as <code>timed_out</code>, and the workflow’s error path runs.</p>
</section>

{/* ======================= API reference ======================= */}
<section id="api-builder" data-group="API reference"><h2>Builder props and callbacks</h2>
<p>The props of <code>{'<WorkflowBuilder>'}</code>. Every one is optional.</p>
<h3>Core</h3>
<ScrollArea className="kws-table-wrap" label="Core"><table className="kws-table"><thead><tr><th>Prop</th><th>What it does</th></tr></thead><tbody>
<tr><td><code>definition</code></td><td>The workflow to edit, read on mount and migrated on load</td></tr>
<tr><td><code>licenseKey</code></td><td>A Workflow or Suite key</td></tr>
<tr><td><code>chrome</code></td><td><code>&apos;full&apos;</code> adds Save and Publish; <code>&apos;embedded&apos;</code>, the default, leaves them to you</td></tr>
<tr><td><code>height</code>, <code>theme</code>, <code>accent</code>, <code>wheel</code>, <code>className</code></td><td>Size; <code>inherit</code>, <code>light</code> or <code>dark</code>; your accent colour; whether the wheel scrolls the page or pans</td></tr>
<tr><td><code>registry</code></td><td>The step manifests, built-in and your own</td></tr>
<tr><td><code>sampleInput</code>, <code>handlers</code>, <code>samples</code></td><td>Test input for dry runs, and handlers or sample outputs for your own steps</td></tr>
</tbody></table></ScrollArea>
<h3>Account and person</h3>
<ScrollArea className="kws-table-wrap" label="Account and person"><table className="kws-table"><thead><tr><th>Prop</th><th>What it does</th></tr></thead><tbody>
<tr><td><code>allowedSteps</code></td><td>Step types or groups this account may use</td></tr>
<tr><td><code>permissions</code></td><td><code>{'{ edit, test, publish, actOnRuns, viewRuns }'}</code>, all <code>true</code> by default</td></tr>
<tr><td><code>readOnly</code>, <code>features</code>, <code>toolbar</code></td><td>View only; switch off features (<code>versions</code>, <code>templates</code>, <code>importExport</code>, <code>copyPaste</code>…); hide toolbar items or add your own buttons</td></tr>
<tr><td><code>locale</code>, <code>messages</code></td><td>The language, and any string to replace</td></tr>
<tr><td><code>context</code></td><td>Who the editor works for, such as <code>{'{ tenantId, userId }'}</code>, passed to every loader</td></tr>
<tr><td><code>validate</code>, <code>workflowFields</code></td><td>Your own rules, and your own workflow settings (saved under <code>settings.host</code>)</td></tr>
</tbody></table></ScrollArea>
<h3>Data your app supplies</h3>
<ScrollArea className="kws-table-wrap" label="Data your app supplies"><table className="kws-table"><thead><tr><th>Prop</th><th>What it does</th></tr></thead><tbody>
<tr><td><code>dataSources</code></td><td>Options for fields with a <code>source</code>, such as Slack channels: <code>{'({ connection, settings, stepType }) => Promise<options>'}</code></td></tr>
<tr><td><code>connections</code>, <code>onRequestConnection</code></td><td>The tenant’s connections, and your flow for a new one or a reconnect</td></tr>
<tr><td><code>formSchema</code></td><td>One of your forms’ schema, so a form trigger’s fields fill the variable picker</td></tr>
<tr><td><code>templates</code>, <code>snippets</code></td><td>Definitions to start from, and saved steps to insert</td></tr>
<tr><td><code>versions</code></td><td><code>{'() => Promise<[{ version, by, at, note, active, definition }]>'}</code>, for the Versions panel</td></tr>
<tr><td><code>env</code>, <code>secrets</code>, <code>sensitive</code></td><td>Constants and secret names for the variable picker, and paths to mask</td></tr>
<tr><td><code>revision</code></td><td>The revision you loaded, for save conflicts</td></tr>
</tbody></table></ScrollArea>
<h3>Callbacks</h3>
<ScrollArea className="kws-table-wrap" label="Callbacks"><table className="kws-table"><thead><tr><th>Prop</th><th>Called when</th></tr></thead><tbody>
<tr><td><code>{'onSave(definition, { baseRevision, force })'}</code></td><td>Saving. Reject with <code>{'{ conflict: true, theirs, revision, by, at }'}</code> when someone else saved first.</td></tr>
<tr><td><code>{'onPublish(definition, { note })'}</code></td><td>Publishing. Blocked while there are errors.</td></tr>
<tr><td><code>onActivateVersion</code>, <code>onDeactivateVersion</code>, <code>onRestoreVersion</code></td><td>Someone acts on a version</td></tr>
<tr><td><code>{'onTestRun(request, { onEvent, signal })'}</code></td><td>A live test run starts</td></tr>
<tr><td><code>onChange</code>, <code>onDirtyChange</code>, <code>onSampleInputChange</code></td><td>The definition, unsaved changes or the test input change</td></tr>
<tr><td><code>onSelect</code>, <code>onValidate</code>, <code>onEvent</code></td><td>The selection, the problems, or any editor event</td></tr>
<tr><td><code>{'onError({ area, error, id })'}</code></td><td>A callback threw, or a part of the editor failed; that part shows Retry and the rest keeps working</td></tr>
</tbody></table></ScrollArea>
<h3>The handle</h3>
<p>Through <code>ref</code>: <code>getDefinition</code>, <code>setDefinition</code>, <code>testRun</code>, <code>validate</code>, <code>save</code>, <code>publish</code>, <code>isDirty</code>, <code>markSaved</code>, <code>setRevision</code>, <code>setTestInput</code>, <code>reloadVersions</code>, <code>fit</code>, <code>select</code>, <code>focus</code>, <code>undo</code>, <code>redo</code>, <code>addStep</code>, <code>updateStep</code> and <code>removeStep</code>, among others.</p>
<h3>Run list and run inspector</h3>
<CodeBlock lang="tsx" label="Runs.tsx" code={`'use client';
import { useState } from 'react';
import { RunInspector, RunList } from '@kraftwizard/workflow-builder';
import type { RunRecord, WorkflowDefinition } from '@kraftwizard/workflow-core';

export function RunHistory({ definition }: { definition: WorkflowDefinition }) {
  const [open, setOpen] = useState<RunRecord | null>(null);
  return (
    <>
      <RunList load={(query) => fetch(\`/api/runs?\${new URLSearchParams({ status: query.status, cursor: query.cursor ?? '' })}\`).then((r) => r.json())} selectedId={open?.id} onOpen={setOpen} />
      <RunInspector
        run={open}
        definition={definition}
        sensitive={['form.phone']}
        permissions={{ actOnRuns: true }}
        onRetry={(run) => fetch(\`/api/runs/\${run.id}/retry\`, { method: 'POST' }).then((r) => r.json())}
      />
    </>
  );
}`} />
<p>Run actions — Retry, Cancel, Pause, Resume, Approve and Reject — appear only with <code>permissions.actOnRuns</code>, the matching callback, and a run status that allows them. <code>subscribe</code> on either keeps them live. The playground on the <Link href="/#playground">home page</Link> shows both on its own test runs.</p>
</section>

<section id="api-runtime" data-group="API reference"><h2>Runtime API</h2>
<ScrollArea className="kws-table-wrap" label="Runtime API"><table className="kws-table"><thead><tr><th>Call</th><th>What it does</th></tr></thead><tbody>
<tr><td><code>{'createRuntime({ storage, queue, credentials, registry, handlers })'}</code></td><td>A runtime over your adapters</td></tr>
<tr><td><code>{'runtime.start(definition, input, { tenantId, idempotencyKey })'}</code></td><td>Queues a run; refuses an invalid definition before anything runs</td></tr>
<tr><td><code>runtime.test(definition, input, options)</code></td><td>Runs a test to the end, waiting for nothing: dry by default</td></tr>
<tr><td><code>runtime.get</code>, <code>list</code>, <code>events</code></td><td>Run history, by tenant, workflow, status, mode and time</td></tr>
<tr><td><code>runtime.cancel</code>, <code>pause</code>, <code>resume</code>, <code>retry</code>, <code>replay</code>, <code>rerun</code>, <code>skip</code></td><td>Act on a run. <code>retry</code> continues from the failed step on the run’s own version.</td></tr>
<tr><td><code>runtime.resumeWait(token, payload)</code>, <code>runtime.decide(…)</code></td><td>Continue a waiting run, exactly once</td></tr>
<tr><td><code>{'runtime.emit(type, payload, { tenantId })'}</code></td><td>Start the workflows listening for your app’s event, and continue the runs waiting for it</td></tr>
<tr><td><code>runtime.activate</code>, <code>deactivate</code></td><td>Turn a published version’s schedule, event listener and webhook route on or off</td></tr>
<tr><td><code>{'runtime.work({ concurrency })'}</code>, <code>drain()</code></td><td>Run a worker (<code>stop()</code> it gracefully), or run the due jobs now</td></tr>
<tr><td><code>runtime.webhooks()</code></td><td>A signed-webhook handler on the runtime’s own storage and credentials</td></tr>
<tr><td><code>runtime.on(type, listener)</code></td><td>Run events as they happen</td></tr>
<tr><td><code>runtime.health</code>, <code>liveness</code>, <code>readiness</code></td><td>Probes for your orchestrator</td></tr>
<tr><td><code>migrate(definition)</code>, <code>validate(definition, options)</code></td><td>Bring a definition up to date, and check it</td></tr>
</tbody></table></ScrollArea>
<h3>Run states</h3>
<p><code>queued</code>, <code>running</code>, <code>waiting</code>, <code>paused</code>, <code>succeeded</code>, <code>failed</code>, <code>filtered</code>, <code>cancelled</code> and <code>timed_out</code>. A run records the workflow, version and definition hash it started on, and finishes on that version, whatever is published meanwhile.</p>
<h3>Retries and errors</h3>
<p>Each step can set retries (0–10), exponential or fixed backoff, a timeout, and whether a failure stops the run — the default — or continues. Retries back off with jitter and honour <code>Retry-After</code>. A workflow can name an error path: another workflow that runs once when a run fails, with the failed step and its error as input.</p>
</section>

{/* ======================= The format ======================= */}
<section id="format" data-group="The format"><h2>The definition</h2>
<p>A workflow is plain JSON you store next to the account it belongs to. This is the lead routing template as Orbit, the site’s pretend customer, stores it.</p>
<CodeBlock lang="json" label="wf_lead_routing.json" code={`{
  "id": "wf_lead_routing",
  "schemaVersion": 1,
  "version": 3,
  "name": "Route new leads",
  "nodes": [
    { "id": "form", "type": "trigger.form", "name": "Contact form submitted", "settings": { "form": "contact-sales", "skipTests": true }, "x": 0, "y": 0 },
    { "id": "size", "type": "logic.if", "name": "50 or more employees?", "settings": { "logic": "all", "conditions": [{ "left": "{{form.employees}}", "op": "gte", "right": "50" }] }, "x": 0, "y": 130 },
    { "id": "nurture", "type": "email.send", "name": "Send nurture email", "settings": { "to": "{{form.workEmail}}", "subject": "Thanks, {{form.fullName | first}}", "body": "Here are three guides to get {{form.company}} started." }, "x": 200, "y": 280 }
  ],
  "edges": [
    { "id": "e1", "from": "form", "to": "size" },
    { "id": "e3", "from": "size", "to": "nurture", "port": "false" }
  ]
}`} />
<ul>
<li><strong>Step IDs</strong> are readable, unique and never reused, so inserting a step leaves stored runs alone. They also name the step’s output: <code>{'{{size.…}}'}</code>.</li>
<li><strong>Ports</strong> name branching outputs: <code>true</code> and <code>false</code> on If / else, <code>case0</code>… and <code>default</code> on Switch, <code>approved</code>, <code>rejected</code> and <code>expired</code> on Request approval, <code>received</code> and <code>timeout</code> on Wait for event, <code>each</code> and <code>done</code> on For each.</li>
<li><strong>Parallel branches</strong>: two connections from one output run both branches, and a Merge brings them back together.</li>
<li><strong>Connections</strong> are IDs; a definition never holds a secret. <code>meta</code> keeps your own data through every load and save.</li>
</ul>
<h3>Built-in steps</h3>
<ScrollArea className="kws-table-wrap" label="Built-in steps"><table className="kws-table"><thead><tr><th>Step</th><th>Type</th><th>What it does</th></tr></thead><tbody>
{BUILT_IN_STEPS.map((s) => (
  <tr key={s.type}><td>{s.label}</td><td><code>{s.type}</code></td><td>{s.description}</td></tr>
))}
</tbody></table></ScrollArea>
</section>

<section id="migrations" data-group="The format"><h2>Versions and migrations</h2>
<p>Every definition carries <code>schemaVersion</code>, and every release ships migrations from every earlier format. The editor and the runtime both migrate on load, so a definition saved by any release keeps working.</p>
<CodeBlock lang="tsx" label="repair.ts" code={`import { migrate, validate, type WorkflowDefinition } from '@kraftwizard/workflow-core';

export function check(stored: unknown, allowedSteps: string[]): { definition: WorkflowDefinition; ok: boolean } {
  const { definition, changes } = migrate(stored); // pure and idempotent
  const { ok, issues } = validate(definition, { allowedSteps });
  // issues: [{ code: 'ref.order', level: 'error', nodeId: 'notify', field: 'message', path: '/nodes/3/settings/message', message: '…' }]
  console.log(changes, issues);
  return { definition, ok };
}`} />
<h3>Issue codes</h3>
<ScrollArea className="kws-table-wrap" label="Issue codes"><table className="kws-table"><thead><tr><th>Code</th><th>Meaning</th></tr></thead><tbody>
<tr><td><code>format.version</code></td><td>A newer format than the runtime knows: upgrade the runtime</td></tr>
<tr><td><code>trigger.none</code>, <code>trigger.many</code></td><td>No trigger, or more than one</td></tr>
<tr><td><code>step.unknown</code>, <code>step.notAllowed</code></td><td>A type the registry doesn’t have, or the account may not use</td></tr>
<tr><td><code>id.invalid</code>, <code>id.duplicate</code>, <code>id.reserved</code></td><td>A step ID that breaks the rules, such as <code>vars</code> or <code>secrets</code></td></tr>
<tr><td><code>edge.port</code>, <code>edge.dangling</code></td><td>A connection from an output the step doesn’t have, or to a step that doesn’t exist</td></tr>
<tr><td><code>graph.cycle</code>, <code>graph.unreachable</code></td><td>A cycle, or a step the trigger never reaches</td></tr>
<tr><td><code>parallel.join</code></td><td>Parallel branches meet at a step that isn’t a Merge</td></tr>
<tr><td><code>field.required</code>, <code>field.type</code>, <code>field.cron</code></td><td>A setting that is missing or doesn’t fit its field</td></tr>
<tr><td><code>template.*</code>, <code>secret.use</code></td><td>A broken template, or a secret used other than whole</td></tr>
<tr><td><code>ref.unknown</code>, <code>ref.order</code>, <code>ref.loop</code></td><td>A reference to a step that doesn’t exist, doesn’t run first, or exists only inside a loop</td></tr>
<tr><td><code>loop.body</code></td><td>A For each with nothing to repeat</td></tr>
<tr><td><code>branch.none</code>, <code>branch.open</code></td><td>Outputs with nothing connected (warnings)</td></tr>
</tbody></table></ScrollArea>
<p>Codes are stable; messages are for people and may change.</p>
<h3>Using a language model</h3>
<p>The format is published as JSON Schema (<code>@kraftwizard/workflow-core/schema.json</code>). Pass a model’s output through <code>migrate()</code> and <code>validate()</code> and send the issues back until it’s valid — your model, on your customer’s key, with nothing of ours in the loop.</p>
<h3>Policy</h3>
<p>Both packages follow semver. The format freezes at v1 before the licence goes on sale; after that a release only adds to it, or changes it with a migration, and the <Link href="/changelog">changelog</Link> says so.</p>
</section>
    </>
  );
}
