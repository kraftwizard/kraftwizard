/**
 * The workflows the site shows. Most are the templates workflow-core ships
 * (packages/workflow-core/templates), as Orbit CRM — the pretend customer the
 * playground embeds the editor in — stores them: an automation of its own ID,
 * made from a template. The rest are the site's own. test/examples.test.ts
 * checks every one: `validate()` finds nothing, and a dry run succeeds.
 */
import { createStepRegistry, type StepManifest, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import aiTriage from '../../../workflow-core/templates/ai-triage.json';
import formToSheet from '../../../workflow-core/templates/form-to-sheet.json';
import invoiceApproval from '../../../workflow-core/templates/invoice-approval.json';
import leadRouting from '../../../workflow-core/templates/lead-routing.json';
import recordToTask from '../../../workflow-core/templates/record-to-task.json';
import webhookToSlack from '../../../workflow-core/templates/webhook-to-slack.json';
import weeklyDigest from '../../../workflow-core/templates/weekly-digest.json';
import welcomeEmail from '../../../workflow-core/templates/welcome-email.json';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** A template file as a definition, without its `$schema` editor hint. */
function definition(json: unknown): WorkflowDefinition {
  const def: WorkflowDefinition & { $schema?: string } = { ...(json as WorkflowDefinition) };
  delete def.$schema;
  return def;
}

/** Every template workflow-core ships, for the editor's Templates panel. */
export const TEMPLATES: WorkflowDefinition[] = [leadRouting, welcomeEmail, invoiceApproval, weeklyDigest, webhookToSlack, aiTriage, recordToTask, formToSheet].map(definition);

/** A template's sample trigger input, `meta.template.input`. */
export const templateInput = (def: WorkflowDefinition): unknown => (def.meta as { template?: { input?: unknown } } | undefined)?.template?.input ?? {};

/* ---------------- Orbit's own step and events ---------------- */

/**
 * Orbit's own step, beside the built-ins in the library: a manifest the
 * editor draws and validates, with settings drawn by the forms renderer.
 * Its handler is Orbit's, on Orbit's server; dry runs use sample output
 * built from `output`. The same manifest as examples/workflow-orbit's.
 */
export const createTicket: StepManifest = {
  type: 'orbit.createTicket',
  version: 1,
  label: 'Create Orbit ticket',
  group: 'Actions',
  icon: 'inbox',
  description: 'Opens a ticket in an Orbit support queue.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [
    { id: 'queue', name: 'queue', type: 'select', props: { label: 'Queue', required: true, options: ['Support', 'Billing', 'Onboarding'] }, template: false, defaultValue: 'Support' },
    { id: 'priority', name: 'priority', type: 'select', props: { label: 'Priority', options: ['Low', 'Normal', 'Urgent'] }, template: false, defaultValue: 'Normal' },
    { id: 'subject', name: 'subject', type: 'text', props: { label: 'Subject', required: true, placeholder: '{{form.company}} needs help' }, template: true },
  ],
  output: { type: 'object', properties: { ticketId: { type: 'string' }, url: { type: 'string' } }, required: ['ticketId', 'url'] },
};

/** The step registry the site's editors use: the built-ins, Orbit's step and the app events workflows start on. */
export function orbitRegistry() {
  return createStepRegistry([createTicket])
    .registerEvent({
      type: 'deal.stageChanged',
      label: 'Deal stage changed',
      description: 'Orbit emits it whenever a deal moves to another stage.',
      payload: {
        type: 'object',
        properties: { dealId: { type: 'string' }, title: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' }, amount: { type: 'number' }, owner: { type: 'string' } },
        required: ['dealId', 'title', 'from', 'to'],
      },
    })
    .registerEvent({
      type: 'invoice.submitted',
      label: 'Invoice submitted',
      description: 'Orbit emits it when someone submits a supplier invoice.',
      payload: {
        type: 'object',
        properties: {
          invoiceId: { type: 'string' },
          amount: { type: 'number' },
          supplier: { type: 'string' },
          managerEmail: { type: 'string', format: 'email' },
          submitterEmail: { type: 'string', format: 'email' },
        },
        required: ['invoiceId', 'amount', 'supplier'],
      },
    });
}

/* ---------------- The playground's workflows ---------------- */

/** One of Orbit's automations, made from a template: its own ID and version. */
const fromTemplate = (json: unknown, id: string, version: number): WorkflowDefinition => ({ ...definition(clone(json)), id, version });

/** The site's own: a For each over the goals a new customer picked. */
const goalTasks = (): WorkflowDefinition => ({
  id: 'wf_goal_tasks',
  schemaVersion: 1,
  version: 2,
  name: 'Tasks for each goal',
  description: 'Creates an onboarding task for every goal a new customer picked, then tells their account owner how many.',
  nodes: [
    { id: 'form', type: 'trigger.form', name: 'Onboarding form submitted', settings: { form: 'onboarding', skipTests: true }, x: 0, y: 0 },
    { id: 'goals', type: 'logic.loop', name: 'For each goal', settings: { items: '{{form.goals}}', onItemError: 'continue', cap: 20 }, x: 0, y: 130 },
    {
      id: 'task',
      type: 'task.create',
      name: 'Create a task',
      settings: { connection: 'conn_tasks', title: 'Set up {{item}} for {{form.company}}', assignee: '{{form.ownerEmail}}', due: '5', notes: '{{item}} is one of the {{form.goals | count}} goals {{form.company}} picked in onboarding.' },
      x: -200,
      y: 270,
    },
    {
      id: 'owner',
      type: 'email.send',
      name: 'Tell the account owner',
      settings: {
        to: '{{form.ownerEmail}}',
        subject: '{{form.company}}: {{goals.count}} onboarding tasks',
        body: 'Hi,\n\n{{form.company}} picked {{goals.count}} goals in onboarding, and each has a task now.',
      },
      x: 200,
      y: 270,
    },
  ],
  edges: [
    { id: 'e1', from: 'form', to: 'goals' },
    { id: 'e2', from: 'goals', to: 'task', port: 'each' },
    { id: 'e3', from: 'goals', to: 'owner', port: 'done' },
  ],
});

export type SampleId = 'leadRouting' | 'welcome' | 'invoiceApproval' | 'goalTasks';

export interface Sample {
  id: SampleId;
  label: string;
  /** The automation's address in Orbit, after `automations/`. */
  slug: string;
  definition: () => WorkflowDefinition;
  /** The test input for dry runs: a submission of the trigger's form, or the event's payload. */
  input: unknown;
  /** What the editor calls that input. */
  inputLabel: string;
}

export const SAMPLES: Record<SampleId, Sample> = {
  leadRouting: {
    id: 'leadRouting',
    label: 'Lead routing',
    slug: 'new-lead-routing',
    definition: () => fromTemplate(leadRouting, 'wf_lead_routing', 3),
    input: templateInput(definition(leadRouting)),
    inputLabel: 'Contact sales sample',
  },
  welcome: {
    id: 'welcome',
    label: 'Welcome email',
    slug: 'welcome-email',
    definition: () => fromTemplate(welcomeEmail, 'wf_welcome_email', 2),
    input: templateInput(definition(welcomeEmail)),
    inputLabel: 'Sign-up sample',
  },
  invoiceApproval: {
    id: 'invoiceApproval',
    label: 'Invoice approval',
    slug: 'invoice-approval',
    definition: () => fromTemplate(invoiceApproval, 'wf_invoice_approval', 4),
    input: templateInput(definition(invoiceApproval)),
    inputLabel: 'Submitted invoice sample',
  },
  goalTasks: {
    id: 'goalTasks',
    label: 'Tasks for each goal',
    slug: 'tasks-for-each-goal',
    definition: goalTasks,
    input: { company: 'Northwind Labs', fullName: 'Grace Hopper', ownerEmail: 'hana.kim@orbit-crm.example', goals: ['Onboarding', 'Reporting', 'Integrations'] },
    inputLabel: 'Onboarding sample',
  },
};

export const SAMPLE_IDS = Object.keys(SAMPLES) as SampleId[];

/** A new, empty workflow, for the builder's "Blank workflow". */
export const blankWorkflow = (): WorkflowDefinition => ({ id: 'wf_new', schemaVersion: 1, version: 1, name: 'Untitled workflow', nodes: [], edges: [] });

/** The hero's definition excerpt: two steps and the routing of lead routing, as Orbit stores it. */
export function heroExcerpt(): unknown {
  const d = SAMPLES.leadRouting.definition();
  const keep = new Set(['size', 'notify']);
  return {
    id: d.id,
    version: d.version,
    nodes: d.nodes.filter((n) => keep.has(n.id)).map((n) => ({ id: n.id, type: n.type, settings: n.settings })),
    edges: d.edges.filter((e) => e.from === 'size').map((e) => ({ from: e.from, to: e.to, port: e.port })),
  };
}
