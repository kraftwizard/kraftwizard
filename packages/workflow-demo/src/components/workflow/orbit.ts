/**
 * Orbit CRM, the pretend customer the site embeds the editor in: what a host
 * passes the workflow builder that isn't the builder's own. Roles, a plan's
 * step allowlist, Orbit's word for a workflow, constants and secret names,
 * connections, live option lists, its forms and a short version history.
 * Orbit's backend lives in this page: it keeps what the editor saves in
 * memory, and the MIT runtime runs every test in the browser. Nothing is
 * sent anywhere. (The design prototype's kit/workflow-demo-host.js, on the
 * real props.)
 */
import type { Connection, ConnectionsAdapter, DataSource, Messages, Option, Permissions, VersionInfo } from '@kraftwizard/workflow-builder';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { SAMPLES, type SampleId } from '../../data/workflows';

export const later = <T,>(value: T, ms = 380): Promise<T> => new Promise((resolve) => setTimeout(() => resolve(value), ms));
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export type RoleId = 'admin' | 'editor' | 'viewer';

/** What Orbit tells the editor the signed-in person may do. */
export const ROLES: Record<RoleId, { label: string; permissions: Permissions }> = {
  admin: { label: 'Admin · edit, publish, act on runs', permissions: { edit: true, test: true, publish: true, actOnRuns: true, viewRuns: true } },
  editor: { label: 'Editor · edit and test', permissions: { edit: true, test: true, publish: false, actOnRuns: false, viewRuns: true } },
  viewer: { label: 'Viewer · read-only', permissions: { edit: false, test: false, publish: false, actOnRuns: false, viewRuns: true } },
};

export type PlanId = 'pro' | 'starter';

/** Orbit's plans: the steps each account may use (`allowedSteps`), by group or type. */
export const PLANS: Record<PlanId, { label: string; allowedSteps: string[] | null }> = {
  pro: { label: 'Pro · every step', allowedSteps: null },
  starter: {
    label: 'Starter · no AI, HTTP or approvals',
    allowedSteps: ['Triggers', 'Logic', 'Utilities', 'email.send', 'slack.message', 'sheets.append', 'task.create', 'crm.create', 'orbit.createTicket'],
  },
};

/** Orbit calls workflows "automations". */
export const ORBIT_TERMS: Record<'en' | 'es', Messages> = {
  en: { 'term.workflow': 'automation', 'term.workflows': 'automations' },
  es: { 'term.workflow': 'automatización', 'term.workflows': 'automatizaciones' },
};

/** Constants Orbit's runtime passes as `env`, readable as `{{env.NAME}}`. */
export const ENV = { ORBIT_REGION: 'eu-west', SUPPORT_INBOX: 'support@orbit-crm.example', DIGEST_TO: 'team@orbit-crm.example' };
/** Secret names for the variable picker; their values never reach the editor. */
export const SECRETS = ['ENRICH_KEY', 'MAIL_KEY', 'ORBIT_API_KEY'];
/** Data the editor masks in Input and Output. */
export const SENSITIVE = ['form.workEmail', 'signup.email'];

/** A field Orbit adds to each workflow's settings, saved under `settings.host`. */
export const WORKFLOW_FIELDS: FieldDefinition[] = [
  { id: 'owner', name: 'owner', type: 'select', props: { label: 'Owner in Orbit', options: ['Hana Kim', 'Priya Shah', 'Sam Lee'] } },
];

/* ---------------- Connections ---------------- */

/** Orbit's connections, by the kind a step asks for. Their credentials stay in Orbit: the editor sees an ID, a label and a status. */
function seedConnections(): Record<string, Connection[]> {
  return {
    slack: [{ id: 'conn_slack', label: 'Orbit HQ', via: 'Slack · signed in', status: 'ok' }],
    partner: [
      { id: 'conn_crm', label: 'Orbit CRM (this account)', via: 'CRM · connector partner', status: 'ok' },
      { id: 'conn_tasks', label: 'Orbit tasks', via: 'Tasks · connector partner', status: 'ok' },
      { id: 'conn_sheets', label: 'ops@orbit-crm.example', via: 'Google Sheets · connector partner', status: 'needs_reauth' },
    ],
    http: [
      { id: 'conn_billing', label: 'Billing API', via: 'API key', status: 'ok' },
      { id: 'conn_reports', label: 'Reports API', via: 'Bearer token', status: 'ok' },
    ],
    ai: [{ id: 'conn_ai', label: 'Orbit’s model key', via: 'OpenAI-compatible API', status: 'ok' }],
  };
}

/**
 * The connections adapter: lists them, makes one from the editor's own New
 * connection dialog (its secret values are dropped here — a real host stores
 * them in its credentials store), and tests one.
 */
export function orbitConnections(): ConnectionsAdapter {
  const all = seedConnections();
  return {
    list: (type) => later((all[type] ?? []).map((c) => ({ ...c })), 300),
    create: (input) => {
      const list = (all[input.type] = all[input.type] ?? []);
      const old = input.reconnect ? list.find((c) => c.id === input.reconnect) : undefined;
      if (old) {
        old.status = 'ok';
        return later({ ...old }, 400);
      }
      const made: Connection = { id: `conn_${input.type}_${list.length + 1}`, label: input.label || `New ${input.type} connection`, via: input.auth, status: 'ok' };
      list.push(made);
      return later({ ...made }, 400);
    },
    test: (connection) =>
      later(connection.status === 'needs_reauth' ? { ok: false, message: 'Google rejected the token: reconnect it' } : { ok: true, message: `Connected as ${connection.label}` }, 600),
  };
}

/* ---------------- Live option lists and forms ---------------- */

const options = (values: string[]): Option[] => values.map((value) => ({ label: value, value }));

/** Orbit's forms: the options of a form trigger's Form, and each one's fields for the variable picker. */
const FORMS: Record<string, { label: string; fields: Array<{ name: string; type: string; label: string; options?: string[] }> }> = {
  'contact-sales': {
    label: 'Contact sales',
    fields: [
      { name: 'company', type: 'text', label: 'Company' },
      { name: 'fullName', type: 'text', label: 'Full name' },
      { name: 'workEmail', type: 'email', label: 'Work email' },
      { name: 'employees', type: 'number', label: 'Employees' },
    ],
  },
  signup: {
    label: 'Sign-up',
    fields: [
      { name: 'fullName', type: 'text', label: 'Full name' },
      { name: 'email', type: 'email', label: 'Email' },
    ],
  },
  onboarding: {
    label: 'Onboarding',
    fields: [
      { name: 'company', type: 'text', label: 'Company' },
      { name: 'fullName', type: 'text', label: 'Full name' },
      { name: 'ownerEmail', type: 'email', label: 'Account owner' },
      { name: 'goals', type: 'checkboxGroup', label: 'Goals', options: ['Onboarding', 'Reporting', 'Integrations', 'Automations'] },
    ],
  },
  'event-registration': {
    label: 'Event registration',
    fields: [
      { name: 'name', type: 'text', label: 'Name' },
      { name: 'email', type: 'email', label: 'Email' },
      { name: 'ticket', type: 'select', label: 'Ticket', options: ['Standard', 'Workshop'] },
    ],
  },
};

/** A form's schema, by the ID the `forms` data source gives, so the editor lists its fields. */
export function formSchema(formId: string) {
  const form = FORMS[formId];
  return form ? { fields: form.fields.map((f) => ({ id: f.name, name: f.name, type: f.type, props: { label: f.label, ...(f.options ? { options: f.options } : {}) } })) } : null;
}

/** Options Orbit looks up live: its forms, Slack channels, pipelines, stages and spreadsheets. */
export const DATA_SOURCES: Record<string, DataSource> = {
  forms: () => later(Object.entries(FORMS).map(([value, f]) => ({ label: f.label, value }))),
  'slack.channels': () => later(options(['#general', '#sales', '#support', '#finance', '#deploys', '#orbit-wins'])),
  'partner.crm.pipelines': () => later(options(['Inbound', 'Partners', 'Renewals'])),
  'partner.crm.stages': () => later(options(['New', 'Qualified', 'Proposal', 'Won', 'Lost'])),
  'partner.sources': () => later([{ label: 'Deals', value: 'deals' }, { label: 'Contacts', value: 'contacts' }]),
  'partner.sheets.files': ({ connection }) =>
    connection === 'conn_sheets' ? later(null, 500).then(() => Promise.reject(new Error('Google says this connection needs re-authorising'))) : later(options(['Registrations 2026', 'Leads 2026'])),
};

/* ---------------- Versions ---------------- */

/** Three published versions of a sample, newest first; the newest is active. */
export function seedVersions(sample: SampleId): VersionInfo[] {
  const current = SAMPLES[sample].definition();
  const v = current.version ?? 1;
  const ago = (hours: number) => new Date(Date.now() - hours * 3600e3).toISOString();
  const older = (back: number, change: (d: WorkflowDefinition) => string | null) => {
    const d = { ...clone(current), version: v - back };
    return { d, note: change(d) };
  };
  const v1 = older(1, (d) => {
    const slack = d.nodes.find((n) => n.type === 'slack.message');
    if (!slack) return null;
    slack.settings = { ...slack.settings, channel: '#general' };
    return 'Alerts go to #general for now.';
  });
  const v2 = older(2, (d) => {
    const action = d.nodes.find((n) => ['email.send', 'task.create', 'crm.create'].includes(n.type));
    if (!action) return null;
    action.disabled = true;
    return `“${action.name}” switched off while the integration is fixed.`;
  });
  return [
    { version: v, by: 'Hana Kim', at: ago(30), note: v1.note ? 'Post to the channel the team actually reads.' : 'Clearer wording.', active: true, definition: current },
    { version: v - 1, by: 'Priya Shah', at: ago(24 * 6), note: v1.note ?? 'Copy changes.', active: false, definition: v1.d },
    { version: v - 2, by: 'Hana Kim', at: ago(24 * 19), note: v2.note ?? 'First version.', active: false, definition: v2.d },
  ].filter((x) => x.version >= 1);
}
