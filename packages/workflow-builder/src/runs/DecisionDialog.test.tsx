import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { createTestRuntime } from '../../../workflow-core/src/testing';
import { RunInspector } from './RunInspector';
import { WorkflowBuilder } from '../builder/WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../builder/types';
import { createRef } from 'react';

afterEach(cleanup);

const def: WorkflowDefinition = {
  id: 'wf_exp',
  schemaVersion: 1,
  name: 'Expenses',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {}, x: 0, y: 0 },
    {
      id: 'ok',
      type: 'approval.request',
      name: 'Manager approves',
      settings: { approver: 'boss@acme.com', form: { fields: [{ id: 'q_amount', name: 'amount', type: 'number', props: { label: 'Approved amount', required: true } }] } },
      x: 0,
      y: 130,
    },
  ],
  edges: [{ id: 'e1', from: 'start', to: 'ok' }],
};

describe('approval decision forms (FLW-11)', () => {
  it('asks for the decision form’s answers before deciding, and passes them to onDecide', async () => {
    const h = createTestRuntime();
    const r = await h.runtime.start(def, {}, { tenantId: 't1' });
    await h.runtime.drain();
    const waiting = (await h.runtime.get('t1', r.id))!;
    const onDecide = vi.fn().mockResolvedValue(undefined);
    const { container } = render(<RunInspector run={waiting} definition={def} permissions={{ actOnRuns: true }} onDecide={onDecide} />);
    fireEvent.click(container.querySelector('[data-run-act="approve"]')!);
    const dialog = await screen.findByRole('dialog', { name: 'Approve' });
    // Required: nothing goes to the host until it's answered.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(within(dialog).getByText(/required/i, { selector: ':not(label)' })).toBeTruthy());
    expect(onDecide).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText(/Approved amount/), { target: { value: '450' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    });
    await waitFor(() => expect(onDecide).toHaveBeenCalled());
    const [rec, decision, values] = onDecide.mock.calls[0];
    expect(rec.id).toBe(waiting.id);
    expect(decision).toBe('approved');
    expect(Number(values.amount)).toBe(450);
    // The runtime accepts what the dialog sent.
    await h.runtime.decide('t1', r.id, 'approved', { by: 'boss@acme.com', values });
    await h.runtime.drain();
    expect((await h.runtime.get('t1', r.id))!.steps.ok.output).toMatchObject({ values: { amount: 450 } });
  });

  it('edits the decision form in the step’s settings and declares the feature', async () => {
    const ref = createRef<WorkflowBuilderHandle>();
    const plain = { ...def, nodes: [def.nodes[0], { ...def.nodes[1], settings: { approver: 'boss@acme.com' } }] };
    render(<WorkflowBuilder ref={ref} definition={plain} />);
    act(() => ref.current!.select('ok'));
    fireEvent.click(await screen.findByRole('button', { name: 'Add a question' }));
    const label = screen.getByLabelText('Question 1');
    fireEvent.change(label, { target: { value: 'Cost centre' } });
    fireEvent.blur(label);
    fireEvent.change(screen.getByLabelText('Answer type for question 1'), { target: { value: 'select' } });
    const opts = screen.getByLabelText(/Options for question 1/);
    fireEvent.change(opts, { target: { value: 'Sales, Engineering' } });
    fireEvent.blur(opts);
    const out = ref.current!.getDefinition();
    const form = out.nodes.find((n) => n.id === 'ok')!.settings.form as { fields: Array<{ name: string; type: string; props: { options: string[] } }> };
    expect(form.fields[0]).toMatchObject({ name: 'costCentre', type: 'select', props: { options: ['Sales', 'Engineering'] } });
    expect(out.requires).toEqual(['approvalForms']);
    expect(ref.current!.validate().filter((i) => i.code === 'approval.form')).toEqual([]);
  });
});
