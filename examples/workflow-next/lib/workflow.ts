import type { WorkflowDefinition } from '@kraftwizard/workflow-core';

export const WORKFLOW_ID = 'wf_leads';

/** The workflow a new account starts with: a webhook from the website, routed by company. */
export const leadRouting = (): WorkflowDefinition => ({
  id: WORKFLOW_ID,
  schemaVersion: 1,
  name: 'Route new leads',
  nodes: [
    { id: 'lead', type: 'trigger.webhook', name: 'New lead from the website', settings: { method: 'POST', path: '/hooks/new-lead', auth: 'hmac' }, x: 0, y: 0 },
    {
      id: 'check',
      type: 'logic.if',
      name: 'Is it a company?',
      settings: { logic: 'all', conditions: [{ left: '{{lead.body.company}}', op: 'notEmpty', right: '' }] },
      x: 0,
      y: 130,
    },
    {
      id: 'notify',
      type: 'app.notifyTeam',
      name: 'Tell sales',
      settings: { team: 'sales', message: 'New lead: {{lead.body.name}} at {{lead.body.company}}' },
      x: -150,
      y: 260,
    },
    { id: 'tag', type: 'util.set', name: 'Mark as personal', settings: { name: 'segment', value: 'personal' }, x: 150, y: 260 },
  ],
  edges: [
    { id: 'e1', from: 'lead', to: 'check' },
    { id: 'e2', from: 'check', to: 'notify', port: 'true' },
    { id: 'e3', from: 'check', to: 'tag', port: 'false' },
  ],
});

/** What the webhook trigger's output looks like, for test runs in the editor. */
export const SAMPLE_INPUT = {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  query: {},
  body: { name: 'Ada Lovelace', email: 'ada@example.com', company: 'Acme' },
};
