/**
 * The app's own steps: paying a claim out and telling someone. Manifests
 * here; their handlers, which write to the app's own records, in
 * `backend.ts`.
 */
import { createStepRegistry, type StepManifest } from '@kraftwizard/workflow-core';

export const payExpense: StepManifest = {
  type: 'app.payExpense',
  version: 1,
  label: 'Pay an expense',
  group: 'Actions',
  icon: 'wallet',
  description: 'Adds an approved claim to the next payroll.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [
    { id: 'claim', name: 'claim', type: 'text', props: { label: 'Claim', required: true }, template: true },
    { id: 'amount', name: 'amount', type: 'text', props: { label: 'Amount', required: true }, template: true },
    { id: 'costCentre', name: 'costCentre', type: 'text', props: { label: 'Cost centre', required: true }, template: true },
  ],
  output: { type: 'object', properties: { payoutId: { type: 'string' } }, required: ['payoutId'] },
};

export const notify: StepManifest = {
  type: 'app.notify',
  version: 1,
  label: 'Notify someone',
  group: 'Actions',
  icon: 'bell',
  description: 'Shows a notification to a person in this app.',
  ports: [{ id: 'out', label: '' }],
  external: true,
  settings: [
    { id: 'to', name: 'to', type: 'text', props: { label: 'To', required: true }, template: true },
    { id: 'message', name: 'message', type: 'textarea', props: { label: 'Message', required: true, rows: 3 }, template: true },
  ],
  output: { type: 'object', properties: { notificationId: { type: 'string' } }, required: ['notificationId'] },
};

export const registry = createStepRegistry([payExpense, notify]);
