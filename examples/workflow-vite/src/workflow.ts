import type { WorkflowDefinition } from '@kraftwizard/workflow-core';

export const WORKFLOW_ID = 'wf_leads';

/** The workflow a new account starts with: the contact form's answers, routed by company. */
export const leadRouting = (): WorkflowDefinition => ({
  id: WORKFLOW_ID,
  schemaVersion: 1,
  name: 'Route new leads',
  nodes: [
    { id: 'form', type: 'trigger.form', name: 'Contact form submitted', settings: { form: 'contact', skipTests: true }, x: 0, y: 0 },
    {
      id: 'check',
      type: 'logic.if',
      name: 'Is it a company?',
      settings: { logic: 'all', conditions: [{ left: '{{form.company}}', op: 'notEmpty', right: '' }] },
      x: 0,
      y: 130,
    },
    { id: 'notify', type: 'app.notifyTeam', name: 'Tell sales', settings: { team: 'sales', message: 'New lead: {{form.name}} at {{form.company}}' }, x: -150, y: 260 },
    { id: 'tag', type: 'util.set', name: 'Mark as personal', settings: { name: 'segment', value: 'personal' }, x: 150, y: 260 },
  ],
  edges: [
    { id: 'e1', from: 'form', to: 'check' },
    { id: 'e2', from: 'check', to: 'notify', port: 'true' },
    { id: 'e3', from: 'check', to: 'tag', port: 'false' },
  ],
});

/** The contact form's answers, for test runs in the editor. */
export const SAMPLE_INPUT = { name: 'Ada Lovelace', email: 'ada@example.com', company: 'Acme' };
