import { afterEach, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { portsOf, createStepRegistry, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../types';

afterEach(cleanup);

const routing = (settings: Record<string, unknown>): WorkflowDefinition => ({
  id: 'wf_route',
  schemaVersion: 1,
  name: 'Route deals',
  nodes: [
    { id: 'start', type: 'trigger.manual', name: 'Start', settings: { inputs: 'seats' }, x: 0, y: 0 },
    { id: 'route', type: 'logic.switch', name: 'Route', settings, x: 0, y: 130 },
  ],
  edges: [{ id: 'e1', from: 'start', to: 'route' }],
});

function setup(settings: Record<string, unknown>) {
  const ref = createRef<WorkflowBuilderHandle>();
  render(<WorkflowBuilder ref={ref} definition={routing(settings)} />);
  act(() => ref.current!.select('route'));
  const insp = within(screen.getByRole('complementary', { name: 'Step settings' }));
  const rules = () => ref.current!.getDefinition().nodes.find((n) => n.id === 'route')!.settings!.rules as Array<{ label: string; logic: string; conditions: unknown[] }>;
  return { ref, insp, rules };
}

describe('Switch settings (FLW-02)', () => {
  it('matching a value: the value and its cases, not the condition cases', () => {
    const { insp } = setup({ mode: 'value', value: '{{start.seats}}', cases: 'small\nlarge' });
    expect(insp.getByRole('combobox', { name: 'Value' })).toBeTruthy();
    expect(insp.getByRole('textbox', { name: 'Cases' })).toBeTruthy();
    expect(insp.queryByRole('button', { name: 'Add a case' })).toBeNull();
  });

  it('matching by conditions: each case’s label, logic and conditions, edited in place', async () => {
    const { ref, insp, rules } = setup({ mode: 'conditions', rules: [{ label: 'Big', logic: 'all', conditions: [{ left: '{{start.seats}}', op: 'gt', right: '10' }] }] });
    // The cases editor loads when such a Switch opens.
    const name = await insp.findByRole('textbox', { name: 'Case 1 name' });
    expect(insp.queryByRole('combobox', { name: 'Value' })).toBeNull();
    expect(insp.queryByRole('textbox', { name: 'Cases' })).toBeNull();
    expect((name as HTMLInputElement).value).toBe('Big');

    fireEvent.change(name, { target: { value: 'Enterprise' } });
    fireEvent.change(insp.getByRole('combobox', { name: 'Case 1 matches when' }), { target: { value: 'any' } });
    await waitFor(() => expect(rules()[0]).toMatchObject({ label: 'Enterprise', logic: 'any' }));

    fireEvent.click(insp.getByRole('button', { name: 'Case 1: Add condition' }));
    await waitFor(() => expect(rules()[0].conditions).toHaveLength(2));

    fireEvent.click(insp.getByRole('button', { name: 'Add a case' }));
    await waitFor(() => expect(rules()).toHaveLength(2));
    await waitFor(() => expect(document.activeElement).toBe(insp.getByRole('textbox', { name: 'Case 2 name' })));
    // Each case is an output, and Other always follows.
    const m = createStepRegistry().get('logic.switch')!;
    expect(portsOf(m, ref.current!.getDefinition().nodes[1].settings).map((p) => p.label)).toEqual(['Enterprise', 'Case 2', 'Other']);
  });

  it('switches what it shows with the mode', async () => {
    const { insp, ref } = setup({ mode: 'value', value: '{{start.seats}}', cases: 'small' });
    // As the Match select, an undo or a co-editor would change it.
    act(() => void ref.current!.updateStep('route', { settings: { mode: 'conditions', value: '{{start.seats}}', cases: 'small' } }));
    expect(await insp.findByRole('button', { name: 'Add a case' })).toBeTruthy();
    expect(insp.queryByRole('combobox', { name: 'Value' })).toBeNull();
    act(() => void ref.current!.updateStep('route', { settings: { mode: 'value', value: '{{start.seats}}', cases: 'small' } }));
    await waitFor(() => expect(insp.queryByRole('button', { name: 'Add a case' })).toBeNull());
    expect(insp.getByRole('combobox', { name: 'Value' })).toBeTruthy();
  });
});
