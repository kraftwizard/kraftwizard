import type { DecisionForm, WorkflowDefinition } from '@kraftwizard/workflow-core';

export const WORKFLOW_ID = 'wf_expenses';
export const CLAIM_FORM_ID = 'expense-claim';

/** What the requester fills in: a form for the MIT form renderer, and the workflow's input. */
export const claimForm = {
  id: CLAIM_FORM_ID,
  version: '1.0.0',
  fields: [
    { id: 'amount', name: 'amount', type: 'number', props: { label: 'Amount (€)', required: true, min: 1 } },
    { id: 'description', name: 'description', type: 'text', props: { label: 'What for', required: true, maxLength: 200 } },
  ],
};

/** What the approver fills in beside the decision. Approving needs the amount and cost centre; rejecting, a note. */
export const decisionForm: DecisionForm = {
  id: 'expense-decision',
  version: '1.0.0',
  fields: [
    { id: 'approvedAmount', name: 'approvedAmount', type: 'number', props: { label: 'Amount to pay (€)', required: true, min: 1 } },
    { id: 'costCentre', name: 'costCentre', type: 'select', props: { label: 'Cost centre', required: true, options: ['Sales', 'Engineering', 'Operations'] } },
    { id: 'note', name: 'note', type: 'textarea', props: { label: 'Note to the requester', maxLength: 500, helperText: 'Needed when you reject.' } },
  ],
};

/** A claim waits for either manager; the decision's answers go on to the payout. */
export const expenseApproval = (): WorkflowDefinition => ({
  id: WORKFLOW_ID,
  schemaVersion: 1,
  version: 1,
  name: 'Expense claim approval',
  nodes: [
    { id: 'claim', type: 'trigger.form', name: 'Expense claim', settings: { form: CLAIM_FORM_ID }, x: 0, y: 0 },
    {
      id: 'approve',
      type: 'approval.request',
      name: 'A manager approves',
      settings: {
        approver: 'max@acme.example',
        approvers: 'lee@acme.example',
        rule: 'any',
        message: '{{claim.requester}} claims €{{claim.amount}} for {{claim.description}}',
        timeout: 48,
        timeoutUnit: 'hours',
        links: true,
        form: decisionForm,
      },
      x: 0,
      y: 130,
    },
    {
      id: 'pay',
      type: 'app.payExpense',
      name: 'Pay it',
      settings: { claim: '{{claim.claimId}}', amount: '{{approve.values.approvedAmount}}', costCentre: '{{approve.values.costCentre}}' },
      x: -220,
      y: 260,
    },
    {
      id: 'paid',
      type: 'app.notify',
      name: 'Tell the requester',
      settings: { to: '{{claim.requester}}', message: 'Approved by {{approve.by}}: €{{approve.values.approvedAmount}} goes out with the next payroll.' },
      x: -220,
      y: 390,
    },
    { id: 'refused', type: 'app.notify', name: 'Say why not', settings: { to: '{{claim.requester}}', message: 'Rejected by {{approve.by}}: {{approve.values.note}}' }, x: 0, y: 260 },
    { id: 'lapsed', type: 'app.notify', name: 'Say nobody decided', settings: { to: '{{claim.requester}}', message: 'Nobody decided within two days; submit it again.' }, x: 220, y: 260 },
  ],
  edges: [
    { id: 'e1', from: 'claim', to: 'approve' },
    { id: 'e2', from: 'approve', to: 'pay', port: 'approved' },
    { id: 'e3', from: 'pay', to: 'paid' },
    { id: 'e4', from: 'approve', to: 'refused', port: 'rejected' },
    { id: 'e5', from: 'approve', to: 'lapsed', port: 'expired' },
  ],
});
