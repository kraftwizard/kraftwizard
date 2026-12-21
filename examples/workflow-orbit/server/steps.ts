/**
 * Orbit's own steps and its event, next to the built-ins. The manifests are
 * data, shared by every process that validates or runs a workflow; the
 * handlers that do the work are in `handlers.ts`, on the worker.
 */
import { createStepRegistry, type StepManifest } from '@kraftwizard/workflow-core';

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
    {
      id: 'queue',
      name: 'queue',
      type: 'select',
      props: { label: 'Queue', required: true, options: ['Support', 'Billing', 'Onboarding'] },
      template: false,
      defaultValue: 'Support',
    },
    { id: 'priority', name: 'priority', type: 'select', props: { label: 'Priority', options: ['Low', 'Normal', 'Urgent'] }, template: false, defaultValue: 'Normal' },
    { id: 'subject', name: 'subject', type: 'text', props: { label: 'Subject', required: true }, template: true },
  ],
  output: { type: 'object', properties: { ticketId: { type: 'string' }, url: { type: 'string' } }, required: ['ticketId', 'url'] },
};

export const stalledDeals: StepManifest = {
  type: 'orbit.stalledDeals',
  version: 1,
  label: 'Find stalled deals',
  group: 'Actions',
  icon: 'search',
  description: 'Lists the open deals that haven’t moved for a number of days.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [{ id: 'days', name: 'days', type: 'number', props: { label: 'Not moved for (days)', required: true, min: 1, max: 365 }, defaultValue: 14 }],
  output: {
    type: 'object',
    properties: { count: { type: 'number' }, titles: { type: 'string' }, deals: { type: 'array', items: { type: 'object' } } },
    required: ['count', 'titles', 'deals'],
  },
};

export const postActivity: StepManifest = {
  type: 'orbit.postActivity',
  version: 1,
  label: 'Post to the activity feed',
  group: 'Actions',
  icon: 'message',
  description: 'Posts a message to a channel of the account’s activity feed in Orbit.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [
    { id: 'channel', name: 'channel', type: 'select', props: { label: 'Channel', required: true, options: ['#sales', '#orbit-wins', '#support'] }, template: false, defaultValue: '#sales' },
    { id: 'message', name: 'message', type: 'textarea', props: { label: 'Message', required: true, rows: 3 }, template: true },
  ],
  output: { type: 'object', properties: { activityId: { type: 'string' } }, required: ['activityId'] },
};

export const registry = createStepRegistry([createTicket, stalledDeals, postActivity]);

// Orbit's event, with the payload every workflow on it can read as {{event.payload.…}}.
registry.registerEvent({
  type: 'deal.stageChanged',
  label: 'Deal stage changed',
  payload: {
    type: 'object',
    properties: { dealId: { type: 'string' }, title: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' }, amount: { type: 'number' }, owner: { type: 'string' } },
    required: ['dealId', 'title', 'from', 'to'],
  },
});
