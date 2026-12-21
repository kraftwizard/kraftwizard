/**
 * The home page's text that carries code or claims: the quick start's tabs,
 * the custom step's source, the packages and the FAQ. Kept here so
 * test/docs-samples.test.ts can compile the code and test/copy.test.ts can
 * hold the claims to the packages.
 */
import type { CodeLang } from '@kraftwizard/site-kit';

export interface QuickStartTab {
  id: string;
  title: string;
  lede: string;
  blocks: Array<{ lang: CodeLang; code: string; label: string }>;
  note: string;
}

export const QUICK_START: QuickStartTab[] = [
  {
    id: 'install',
    title: 'Install',
    lede: 'The runtime goes in your backend, the editor in your frontend. Both ship TypeScript types, ESM and CommonJS, for Node 22 and later.',
    blocks: [
      {
        lang: 'shell',
        label: 'Terminal',
        code: `# backend (MIT)
$ npm i @kraftwizard/workflow-core

# frontend (licensed)
$ npm i @kraftwizard/workflow-builder @kraftwizard/workflow-core @kraftwizard/forms-core`,
      },
    ],
    note: 'You don’t need @kraftwizard/forms-builder: the editor’s settings panels use the free MIT form renderer.',
  },
  {
    id: 'embed',
    title: 'Embed the editor',
    lede: 'Mount the editor where your users manage automations. It hands you the definition on save and stores nothing itself.',
    blocks: [
      {
        lang: 'tsx',
        label: 'AutomationEditor.tsx',
        code: `'use client';
import { WorkflowBuilder } from '@kraftwizard/workflow-builder';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import '@kraftwizard/workflow-builder/styles.css';

export function AutomationEditor({ automation }: { automation: { id: string; definition: WorkflowDefinition; revision: number; lastSubmission: unknown } }) {
  return (
    <WorkflowBuilder
      definition={automation.definition}
      revision={automation.revision}
      licenseKey={process.env.NEXT_PUBLIC_KRAFTWIZARD_LICENSE}
      sampleInput={automation.lastSubmission} // what test runs start with
      onSave={(definition, { baseRevision }) => saveAutomation(automation.id, definition, baseRevision)}
    />
  );
}`,
      },
    ],
    note: 'Test runs execute the MIT runtime in the browser against sample input: no backend call while designing.',
  },
  {
    id: 'run',
    title: 'Run a workflow',
    lede: 'Create a runtime with your adapters, start runs from your own code, and let a worker drive the queue.',
    blocks: [
      {
        lang: 'tsx',
        label: 'worker.ts',
        code: `import { createRuntime } from '@kraftwizard/workflow-core';
import { builtInHandlers } from '@kraftwizard/workflow-core/steps';
import { postgresAdapters } from '@kraftwizard/workflow-core/postgres';

export const runtime = createRuntime({
  ...postgresAdapters(pool),
  credentials, // each tenant's secrets and app connections
  handlers: builtInHandlers({ mail }), // HTTP, Slack and AI; email through your transport
});

// When one of your forms is submitted:
await runtime.start(definition, submission, { tenantId: account.id });

// A worker process drives the queue.
runtime.work({ concurrency: 10 });`,
      },
    ],
    note: 'Every run is resumable: the runtime saves it after each step, so a crash or a deploy picks up where it stopped.',
  },
  {
    id: 'custom',
    title: 'Custom steps',
    lede: 'Register your product’s own actions. They appear in the editor’s library next to the built-in steps.',
    blocks: [
      {
        lang: 'tsx',
        label: 'steps.ts',
        code: `import { createStepRegistry, type StepManifest } from '@kraftwizard/workflow-core';

const createTicket: StepManifest = {
  type: 'orbit.createTicket',
  version: 1,
  label: 'Create Orbit ticket',
  group: 'Actions',
  icon: 'inbox',
  description: 'Opens a ticket in an Orbit support queue.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [{ id: 'queue', name: 'queue', type: 'select', props: { label: 'Queue', options: ['Support', 'Billing'] } }],
  output: { type: 'object', properties: { ticketId: { type: 'string' } } },
};

// One registry for createRuntime({ registry, handlers }) and <WorkflowBuilder registry={registry} />.
export const registry = createStepRegistry([createTicket]);`,
      },
    ],
    note: 'For what no step does, Run code takes a short JavaScript function. It runs behind a real isolation boundary, in @kraftwizard/workflow-core/sandbox, and is off for every tenant until you turn it on.',
  },
  {
    id: 'adapters',
    title: 'Adapters',
    lede: 'Postgres adapters ship in the box, so self-hosting needs nothing else. Implement the interfaces to run on what you already have.',
    blocks: [
      {
        lang: 'tsx',
        label: 'adapters.test.ts',
        code: `import { describe, expect, it } from 'vitest';
import { describeQueueConformance, describeStorageConformance } from '@kraftwizard/workflow-core/testing';

// Your own adapters pass the same suites as the built-in ones.
describeStorageConformance('our storage', (clock) => ourStorage(clock), { describe, it, expect: expect as never });
describeQueueConformance('our queue', (clock) => ourQueue(clock), { describe, it, expect: expect as never });`,
      },
    ],
    note: 'Four adapters in all: storage, queue, credentials, and the handlers for your steps.',
  },
];

/** The playground's "Run it in Node": Orbit's backend for the workflow open in the editor. */
export const nodeCode = (workflowId: string) => `// server/automations.ts: runs in Orbit's backend, not ours
import { createRuntime } from '@kraftwizard/workflow-core';
import { builtInHandlers } from '@kraftwizard/workflow-core/steps';
import { postgresAdapters } from '@kraftwizard/workflow-core/postgres';

export const runtime = createRuntime({
  ...postgresAdapters(pool), // runs, events and the job queue: retries, delays and schedules
  credentials, // each account's secrets and connections
  handlers: builtInHandlers({ mail }),
});

// Called when an Orbit form is submitted
export async function onFormSubmitted(accountId: string, submission: Record<string, unknown>) {
  const automation = await db.automations.find(accountId, '${workflowId}');
  await runtime.start(automation.definition, submission, { tenantId: accountId });
}

// A worker process drives the queue
runtime.work({ concurrency: 10 });`;

/** Orbit's custom step on the home page, beside its settings drawn by the forms renderer. */
export const CUSTOM_STEP_CODE = `import { createStepRegistry, RetryableError, type StepHandler, type StepManifest } from '@kraftwizard/workflow-core';

export const createTicket: StepManifest = {
  type: 'orbit.createTicket',
  version: 1,
  label: 'Create Orbit ticket',
  group: 'Actions',
  icon: 'inbox',
  description: 'Opens a ticket in an Orbit support queue.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  // Settings are form fields: the editor draws them for you.
  settings: [
    { id: 'queue', name: 'queue', type: 'select', props: { label: 'Queue', required: true, options: ['Support', 'Billing', 'Onboarding'] } },
    { id: 'priority', name: 'priority', type: 'radio', props: { label: 'Priority', options: ['Low', 'Normal', 'Urgent'] } },
    { id: 'subject', name: 'subject', type: 'text', props: { label: 'Subject', placeholder: '{{form.company}} needs help' }, template: true },
    { id: 'notify', name: 'notify', type: 'switch', props: { label: 'Notify the account owner' } },
  ],
  output: { type: 'object', properties: { ticketId: { type: 'string' }, url: { type: 'string' } } },
};

export const registry = createStepRegistry([createTicket]);

// On your server: what the step does, with retries like the built-ins.
export const createTicketHandler: StepHandler = async ({ settings, idempotencyKey, signal }) => {
  const res = await fetch('https://api.orbit-crm.example/v1/tickets', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
    body: JSON.stringify(settings),
    signal,
  });
  if (!res.ok) throw new RetryableError(\`Orbit answered \${res.status}\`);
  const ticket = (await res.json()) as { id: string; url: string };
  return { output: { ticketId: ticket.id, url: ticket.url } };
};`;

/** The custom step's settings, as the code above declares them, for the live panel. */
export const CUSTOM_STEP_SETTINGS = [
  { id: 'queue', name: 'queue', type: 'select', props: { label: 'Queue', required: true, options: ['Support', 'Billing', 'Onboarding'] } },
  { id: 'priority', name: 'priority', type: 'radio', props: { label: 'Priority', options: ['Low', 'Normal', 'Urgent'] } },
  { id: 'subject', name: 'subject', type: 'text', props: { label: 'Subject', placeholder: '{{form.company}} needs help' } },
  { id: 'notify', name: 'notify', type: 'switch', props: { label: 'Notify the account owner' } },
];

export const PACKAGES = [
  { name: '@kraftwizard/workflow-core', licence: 'MIT', desc: 'Workflow format, validator, runtime, built-in steps and the Postgres adapters' },
  { name: '@kraftwizard/expressions', licence: 'MIT', desc: 'Conditions and data mapping without eval, shared with Forms' },
  { name: '@kraftwizard/workflow-builder', licence: 'Commercial', desc: 'The visual editor, run list and run inspector' },
] as const;

export const FAQ: Array<[string, string]> = [
  ['Do you run my customers’ workflows?', 'No. workflow-core runs inside your backend, on your infrastructure, and the editor runs in your app. No KraftWizard servers are involved, so there’s nothing of ours to go down.'],
  ['What happens if I stop paying?', 'Your workflows keep running. The runtime is MIT, so running a workflow never depends on a licence. The licence covers the visual editor and its updates.'],
  ['Do I need a Forms licence too?', 'No. The editor’s settings panels use the free MIT form renderer, so a Workflow licence stands on its own.'],
  ['Which database and queue do I need?', 'Postgres, for the storage and queue adapters that ship with the runtime, so self-hosting needs nothing else. Anything else works by implementing the adapter interfaces, checked by the same conformance suites.'],
  ['Can I add my own steps?', 'Yes. A step is a manifest — its type, its settings declared as form fields and its output — and a handler on your server. It shows up in the editor’s library like the built-in steps.'],
  ['Do test runs send real emails?', 'Not by default. A dry run executes the logic and mapping for real and returns sample output for every outside step, in the browser. If you pass onTestRun, people can also start a live test run, which your backend runs for real, marked as a test.'],
  ['Can I limit which steps each customer gets?', 'Yes. Pass allowedSteps per account — step types or whole groups — and the editor hides the rest, refuses pasted or imported ones and flags any already in a workflow. Give the runtime the same list: it checks it when a run starts.'],
  ['Are AI steps included?', 'Yes: Classify, Summarize and Extract fields, and Call MCP tool. They reach a model through a connection, on your customer’s key or yours — never ours — and dry runs return sample output, so designing a workflow spends no tokens.'],
  ['Which frameworks does the editor support?', 'React 18 and 19, and custom elements (@kraftwizard/workflow-builder/element) for Vue, Angular or plain JavaScript. The runtime is plain TypeScript and runs anywhere Node 22 does.'],
  ['Why is there a React Flow link on the canvas?', 'The canvas is built on React Flow, which is MIT licensed and asks for that small attribution. It stays, white-label or not.'],
  ['Can users run their own code in a step?', 'Only if you turn it on. Run code takes a short JavaScript function and runs it behind a real isolation boundary — a separate process, a WebAssembly interpreter, no access to your host — and it is off for every tenant until you enable it.'],
  ['How is it priced?', 'A perpetual licence with 12 months of updates, by where the builder is deployed: internal use, a SaaS app with unlimited tenants, or OEM, each quoted by our sales team. Never by runs, tenants or seats. The runtime is free.'],
  ['Is there a hosted version?', 'Yes. KraftWizard, our app, runs these same packages for teams who don’t want to operate anything.'],
];
