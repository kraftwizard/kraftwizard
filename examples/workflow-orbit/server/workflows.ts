/**
 * The automations every Orbit account starts with. In Orbit's product the
 * account builds these in the embedded editor and Orbit stores them; here
 * they are fixed, and `seed()` activates them on start.
 */
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';

export const DEAL_WON = 'wf_deal_won';
export const STALLED_DIGEST = 'wf_stalled_digest';
export const SUPPORT_REQUEST = 'wf_support_request';

/** Orbit's event starts it: a won deal books a kick-off ticket and tells the team. */
export const dealWon = (): WorkflowDefinition => ({
  id: DEAL_WON,
  schemaVersion: 1,
  version: 1,
  name: 'Deal won → kick-off',
  nodes: [
    { id: 'event', type: 'trigger.event', name: 'Deal stage changed', settings: { event: 'deal.stageChanged' }, x: 0, y: 0 },
    { id: 'won', type: 'logic.if', name: 'Won?', settings: { logic: 'all', conditions: [{ left: '{{event.payload.to}}', op: 'eq', right: 'Won' }] }, x: 0, y: 130 },
    {
      id: 'kickoff',
      type: 'orbit.createTicket',
      name: 'Book the kick-off',
      settings: { queue: 'Onboarding', priority: 'Normal', subject: 'Kick-off call: {{event.payload.title}}' },
      x: -150,
      y: 260,
    },
    {
      id: 'cheer',
      type: 'orbit.postActivity',
      name: 'Tell #orbit-wins',
      settings: { channel: '#orbit-wins', message: 'Won: {{event.payload.title}} (€{{event.payload.amount}}), kick-off {{kickoff.ticketId}}' },
      x: -150,
      y: 390,
    },
  ],
  edges: [
    { id: 'e1', from: 'event', to: 'won' },
    { id: 'e2', from: 'won', to: 'kickoff', port: 'true' },
    { id: 'e3', from: 'kickoff', to: 'cheer' },
  ],
});

/** A schedule starts it: every weekday at 09:00 in London, the stalled deals go to #sales. */
export const stalledDigest = (): WorkflowDefinition => ({
  id: STALLED_DIGEST,
  schemaVersion: 1,
  version: 1,
  name: 'Stalled deals digest',
  settings: { timezone: 'Europe/London' },
  nodes: [
    { id: 'schedule', type: 'trigger.schedule', name: 'Weekdays at 09:00', settings: { cron: '0 9 * * 1-5', timezone: 'Europe/London' }, x: 0, y: 0 },
    { id: 'stalled', type: 'orbit.stalledDeals', name: 'Find stalled deals', settings: { days: 14 }, x: 0, y: 130 },
    { id: 'digest', type: 'orbit.postActivity', name: 'Post the digest', settings: { channel: '#sales', message: 'Stalled deals this morning ({{stalled.count}}): {{stalled.titles}}' }, x: 0, y: 260 },
  ],
  edges: [
    { id: 'e1', from: 'schedule', to: 'stalled' },
    { id: 'e2', from: 'stalled', to: 'digest' },
  ],
});

/** A signed webhook starts it: the website's support form opens a ticket. */
export const supportRequest = (): WorkflowDefinition => ({
  id: SUPPORT_REQUEST,
  schemaVersion: 1,
  version: 1,
  name: 'Support request → ticket',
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

export const WORKFLOWS = [dealWon, stalledDigest, supportRequest];
