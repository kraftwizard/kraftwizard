/**
 * The New connection dialog's own strings load with it (CON-03): opened
 * first, before they're here, it shows them once they arrive, not their keys.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../types';

afterEach(cleanup);

describe('the New connection dialog, opened first', () => {
  it('labels its fields from its strings once they load, never with their keys', async () => {
    const definition: WorkflowDefinition = {
      id: 'wf_c',
      schemaVersion: 1,
      name: 'C',
      nodes: [
        { id: 'start', type: 'trigger.manual', name: 'Start', settings: {}, x: 0, y: 0 },
        { id: 'tell', type: 'slack.message', name: 'Tell sales', settings: { channel: '#sales', message: 'Hi' }, x: 0, y: 130 },
      ],
      edges: [{ id: 'e1', from: 'start', to: 'tell' }],
    };
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={definition} connections={{ list: vi.fn(async () => []), create: vi.fn() }} />);
    act(() => ref.current!.select('tell'));
    const insp = within(screen.getByRole('complementary', { name: 'Step settings' }));
    fireEvent.click(await insp.findByRole('button', { name: /New connection/ }));
    const dialog = await screen.findByRole('dialog', { name: 'New connection' });
    // Regression: the fields were worked out before the strings arrived, and kept `connd.name`.
    expect(await within(dialog).findByRole('textbox', { name: /Connection name/ })).toBeTruthy();
    expect(dialog.textContent).not.toMatch(/connd\.|auth\.[a-z]/);
  });
});
