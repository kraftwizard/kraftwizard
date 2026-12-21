/**
 * Connections on the canvas, drawn here with fake sizes (src/test/measure.ts):
 * every delete offers Undo (CNV-07).
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle } from './types';
import { leadRouting } from '../test/fixtures';
import { measureEverything } from '../test/measure';

beforeAll(measureEverything);
afterEach(cleanup);

describe('every delete offers Undo (CNV-07)', () => {
  it('deletes a connection with an Undo toast that brings it back', async () => {
    const ref = createRef<WorkflowBuilderHandle>();
    const { container } = render(<WorkflowBuilder ref={ref} definition={leadRouting()} />);
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    const edges = () => ref.current!.getDefinition().edges.map((e) => e.id);
    fireEvent.click(container.querySelector('.react-flow__edge[data-id="e3"]')!);
    fireEvent.keyDown(container.querySelector('.kwwb')!, { key: 'Delete' });
    expect(edges()).not.toContain('e3');
    const toasts = within(container.querySelector<HTMLElement>('.kw-toasts')!);
    expect(toasts.getByText('Connection deleted')).toBeTruthy();
    fireEvent.click(toasts.getByRole('button', { name: 'Undo' }));
    expect(edges()).toContain('e3');
    expect(toasts.queryByText('Connection deleted')).toBeNull();
  });
});
