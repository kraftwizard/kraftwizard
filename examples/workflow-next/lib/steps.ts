/**
 * This app's own steps, next to the built-ins. The manifest is data: the
 * editor (client) and the runtime (server) share it. The handler that does
 * the work lives on the server only, in `backend.ts`.
 */
import { createStepRegistry, type StepManifest } from '@kraftwizard/workflow-core';

export const notifyTeam: StepManifest = {
  type: 'app.notifyTeam',
  version: 1,
  label: 'Notify a team',
  group: 'Actions',
  icon: 'flag',
  description: 'Posts a message to a team’s inbox in this app.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [
    {
      id: 'team',
      name: 'team',
      type: 'select',
      props: { label: 'Team', required: true, options: [{ label: 'Sales', value: 'sales' }, { label: 'Support', value: 'support' }] },
      template: false,
      defaultValue: 'sales',
    },
    { id: 'message', name: 'message', type: 'textarea', props: { label: 'Message', required: true, rows: 3 }, template: true },
  ],
  output: { type: 'object', properties: { notificationId: { type: 'string' }, team: { type: 'string' } }, required: ['notificationId', 'team'] },
};

export const postToChat: StepManifest = {
  type: 'app.postToChat',
  version: 1,
  label: 'Post to chat',
  group: 'Actions',
  icon: 'message',
  description: 'Posts a message to a channel of a chat workspace the account connected.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [
    // The picker lists the account's `chat` connections; the definition keeps only the ID.
    { id: 'connection', name: 'connection', type: 'connection', connection: 'chat', props: { label: 'Chat workspace', required: true }, template: false },
    { id: 'channel', name: 'channel', type: 'select', props: { label: 'Channel', required: true, options: ['#general', '#sales', '#support'] }, template: false, defaultValue: '#sales' },
    { id: 'message', name: 'message', type: 'textarea', props: { label: 'Message', required: true, rows: 3 }, template: true },
  ],
  output: { type: 'object', properties: { messageId: { type: 'string' }, workspace: { type: 'string' } }, required: ['messageId', 'workspace'] },
};

export const registry = createStepRegistry([notifyTeam, postToChat]);
