import type { WorkflowDefinition } from '@kraftwizard/workflow-core';

/** A small lead-routing workflow used across the component tests. */
export const leadRouting = (): WorkflowDefinition => ({
  id: 'wf_leads',
  schemaVersion: 1,
  name: 'Route new leads',
  nodes: [
    { id: 'form', type: 'trigger.form', name: 'Contact form submitted', settings: { form: 'contact', skipTests: true }, x: 0, y: 0 },
    { id: 'check', type: 'logic.if', name: 'Is it a company?', settings: { logic: 'all', conditions: [{ left: '{{form.company}}', op: 'notEmpty', right: '' }] }, x: 0, y: 130 },
    { id: 'email', type: 'email.send', name: 'Welcome email', settings: { to: '{{form.email}}', subject: 'Thanks, {{form.name}}', body: 'We’ll be in touch.' }, x: -150, y: 260 },
    { id: 'tag', type: 'util.set', name: 'Mark as personal', settings: { name: 'segment', value: 'personal' }, x: 150, y: 260 },
  ],
  edges: [
    { id: 'e1', from: 'form', to: 'check' },
    { id: 'e2', from: 'check', to: 'email', port: 'true' },
    { id: 'e3', from: 'check', to: 'tag', port: 'false' },
  ],
});
