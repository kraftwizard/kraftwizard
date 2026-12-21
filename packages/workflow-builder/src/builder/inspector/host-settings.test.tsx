/**
 * Settings the host fills: a webhook trigger shows the address
 * the host gives it, read-only, in place of its path, and `hiddenSettings`
 * hides any setting by step type, leaving its value as it is.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle, WorkflowBuilderProps } from '../types';

afterEach(cleanup);

const hooked = (): WorkflowDefinition => ({
  id: 'wf_leads',
  schemaVersion: 1,
  name: 'Leads',
  nodes: [
    { id: 'hook', type: 'trigger.webhook', name: 'Lead arrives', settings: { method: 'POST', path: '/old', auth: 'hmac' }, x: 0, y: 0 },
    { id: 'note', type: 'util.set', name: 'Note', settings: { name: 'x', value: '1' }, x: 0, y: 130 },
  ],
  edges: [{ id: 'e1', from: 'hook', to: 'note' }],
});

function open(props: Partial<WorkflowBuilderProps>, step: string) {
  const ref = createRef<WorkflowBuilderHandle>();
  render(<WorkflowBuilder ref={ref} definition={hooked()} {...props} />);
  act(() => ref.current!.select(step));
  return { ref, insp: within(screen.getByRole('complementary', { name: 'Step settings' })) };
}

describe('settings the host fills', () => {
  it('shows the webhook address the host gives, read-only and copyable, in place of the path', async () => {
    const webhookUrl = vi.fn(({ workflowId, stepId }: { workflowId: string; stepId: string }) => `https://hooks.acme.example/t_acme/${workflowId}/${stepId}`);
    const { ref, insp } = open({ webhookUrl, context: { tenantId: 't_acme' } }, 'hook');
    const url = (await insp.findByRole('textbox', { name: 'Webhook URL' })) as HTMLInputElement;
    expect(url.value).toBe('https://hooks.acme.example/t_acme/wf_leads/hook');
    expect(url.readOnly).toBe(true);
    expect(webhookUrl).toHaveBeenCalledWith({ workflowId: 'wf_leads', stepId: 'hook', context: { tenantId: 't_acme' } });
    // Regression: the path showed, editable, though the host's address is what counts.
    expect(insp.queryByRole('textbox', { name: /^Path/ })).toBeNull();
    expect(insp.getByRole('combobox', { name: /Verify requests with/ })).toBeTruthy();
    fireEvent.click(insp.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText(/Copied https:\/\/hooks\.acme\.example/)).toBeTruthy();
    // The setting's value stays as it was.
    expect(ref.current!.getDefinition().nodes[0].settings!.path).toBe('/old');
  });

  it('hides the settings a host fills itself, by step type, and shows the path when the host gives no address', async () => {
    const { insp } = open({ hiddenSettings: { 'util.set': ['value'] } }, 'note');
    expect(await insp.findByRole('textbox', { name: /^Name/ })).toBeTruthy();
    expect(insp.queryByRole('combobox', { name: /^Value/ })).toBeNull();
    cleanup();
    const plain = open({}, 'hook');
    expect(await plain.insp.findByRole('textbox', { name: /^Path/ })).toBeTruthy();
    expect(plain.insp.queryByRole('textbox', { name: 'Webhook URL' })).toBeNull();
  });
});
