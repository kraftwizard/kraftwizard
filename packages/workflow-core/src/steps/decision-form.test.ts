import { describe, expect, it } from 'vitest';
import { checkDecisionValues, decisionFormProblems, sampleDecisionValues, type DecisionForm } from './decision-form';
import { createTestRuntime } from '../testing';
import { DecisionValuesError } from '../runtime/errors';
import { migrate } from '../format/migrate';
import { validate } from '../format/validate';
import type { WorkflowDefinition } from '../format/types';

const FORM: DecisionForm = {
  fields: [
    { name: 'amount', type: 'number', props: { label: 'Approved amount', required: true, min: 0, max: 10_000 } },
    { name: 'reason', type: 'textarea', props: { label: 'Reason' } },
    { name: 'costCentre', type: 'select', props: { label: 'Cost centre', options: ['sales', { label: 'Engineering', value: 'eng' }] } },
    { name: 'urgent', type: 'checkbox', props: { label: 'Urgent' } },
  ],
};

describe('decision forms (FLW-11)', () => {
  it('checks required fields, types, options and limits, and keeps only declared fields', () => {
    expect(checkDecisionValues(FORM, { amount: '120.5', costCentre: 'eng', extra: 'dropped' })).toEqual({ values: { amount: 120.5, costCentre: 'eng', urgent: false }, issues: [] });
    const bad = checkDecisionValues(FORM, { amount: 20_000, costCentre: 'marketing', urgent: 'yes' });
    expect(bad.issues.map((i) => i.field).sort()).toEqual(['amount', 'costCentre', 'urgent']);
    expect(checkDecisionValues(FORM, {}).issues).toEqual([{ field: 'amount', message: 'Approved amount is required' }]);
  });

  it('reports a form it can’t use', () => {
    expect(decisionFormProblems({ fields: [] })).toEqual(['The decision form has no fields']);
    expect(decisionFormProblems({ fields: [{ name: 'a', type: 'signature' }, { name: 'a', type: 'select' }] }).length).toBe(3);
    expect(decisionFormProblems(FORM)).toEqual([]);
    expect(checkDecisionValues(FORM, sampleDecisionValues(FORM)).issues).toEqual([]);
  });

  const def = (form?: unknown): WorkflowDefinition => ({
    id: 'wf_exp',
    schemaVersion: 1,
    name: 'Expenses',
    nodes: [
      { id: 'start', type: 'trigger.manual', settings: { inputs: 'amount' } },
      { id: 'ok', type: 'approval.request', settings: { approver: 'boss@acme.com', message: 'Approve {{start.amount}}?', ...(form !== undefined ? { form } : {}) } },
      { id: 'pay', type: 'util.set', settings: { name: 'paid', value: '{{ok.values.amount}}' } },
    ],
    edges: [
      { id: 'e1', from: 'start', to: 'ok' },
      { id: 'e2', from: 'ok', to: 'pay', port: 'approved' },
    ],
  });

  it('validates the form and declares the feature', () => {
    expect(validate(def({ fields: [] })).issues.find((i) => i.field === 'form')?.code).toBe('approval.form');
    expect(validate(def(FORM)).issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(migrate(def(FORM)).definition.requires).toEqual(['approvalForms']);
    expect(migrate(def(null)).definition.requires).toBeUndefined();
  });

  it('refuses answers that don’t fit, then resumes with the checked values', async () => {
    const h = createTestRuntime();
    let requestedForm: unknown;
    h.runtime.on('approval.requested', (e) => {
      requestedForm = e.data?.form;
    });
    const r = await h.runtime.start(def(FORM), { amount: 500 }, { tenantId: 't1' });
    await h.runtime.drain();
    const token = h.tokenFor(h.approvals[0].nodeId);
    expect(h.approvals[0].form).toEqual(FORM);
    expect(requestedForm).toEqual(FORM);
    expect((await h.runtime.get('t1', r.id))!.waiting?.form).toEqual(FORM);
    await expect(h.runtime.resumeWait(token, { decision: 'approved', values: { amount: 'lots' } })).rejects.toBeInstanceOf(DecisionValuesError);
    await expect(h.runtime.decide('t1', r.id, 'approved', { by: 'boss@acme.com', values: {} })).rejects.toMatchObject({ code: 'approval.values', issues: [{ field: 'amount' }] });
    expect((await h.runtime.get('t1', r.id))!.status).toBe('waiting');
    await h.runtime.decide('t1', r.id, 'approved', { by: 'boss@acme.com', comment: 'Within budget', values: { amount: '450', reason: 'Trimmed' } });
    await h.runtime.drain();
    const done = (await h.runtime.get('t1', r.id))!;
    expect(done.steps.ok.output).toMatchObject({ decision: 'approved', by: 'boss@acme.com', comment: 'Within budget', values: { amount: 450, reason: 'Trimmed', urgent: false } });
    expect(done.steps.pay.output).toEqual({ name: 'paid', value: 450 });
  });

  it('fills in valid answers when a test run chooses the outcome (TST-08)', async () => {
    const h = createTestRuntime();
    const r = await h.runtime.test(def(FORM), { amount: 1 }, { tenantId: 't1', outcomes: { ok: 'approved' } });
    expect(r.steps.ok.output).toMatchObject({ decision: 'approved', values: { amount: 0 } });
  });
});
