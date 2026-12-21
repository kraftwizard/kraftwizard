/**
 * Focus (EMB-28): where it goes after a delete is undone from its toast, and
 * dialogs keeping Tab inside them. Reduced motion, which jsdom can't show, is
 * checked in a real browser (e2e/workflow/canvas.spec.ts).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle } from './types';
import { leadRouting } from '../test/fixtures';

afterEach(cleanup);

const frame = () => act(() => new Promise<void>((r) => requestAnimationFrame(() => r())));

describe('focus (EMB-28)', () => {
  it('stays with the editor when a delete is undone from its toast', async () => {
    const ref = createRef<WorkflowBuilderHandle>();
    const { container } = render(<WorkflowBuilder ref={ref} definition={leadRouting()} />);
    act(() => ref.current!.select('tag'));
    const step = container.querySelector<HTMLElement>('.react-flow__node[data-id="tag"]')!;
    act(() => step.focus());
    fireEvent.keyDown(step, { key: 'Delete' });
    expect(ref.current!.getDefinition().nodes.some((n) => n.id === 'tag')).toBe(false);
    const undo = container.querySelector<HTMLElement>('.kw-toast button')!;
    act(() => undo.focus());
    fireEvent.click(undo);
    await frame();
    expect(ref.current!.getDefinition().nodes.some((n) => n.id === 'tag')).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
    expect(container.contains(document.activeElement)).toBe(true);
  });

  it('keeps Tab inside a dialog while it is open', async () => {
    const { container } = render(<WorkflowBuilder definition={leadRouting()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Test input' }));
    const dialog = await screen.findByRole('dialog', { name: 'Test input' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    const close = dialog.querySelector<HTMLElement>('[data-pop-close]')!;
    const apply = screen.getByRole('button', { name: 'Use this input' });
    // Past the last control, Tab comes back to the first; Shift+Tab from the first goes to the last.
    act(() => apply.focus());
    fireEvent.keyDown(apply, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(apply);
    expect(container.contains(dialog)).toBe(true);
  });

  it('brings focus back when the browser’s own Tab leaves the dialog from a control in the middle', async () => {
    render(<WorkflowBuilder definition={leadRouting()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Test input' }));
    const dialog = await screen.findByRole('dialog', { name: 'Test input' });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    const close = dialog.querySelector<HTMLElement>('[data-pop-close]')!;
    const middle = dialog.querySelector<HTMLElement>('textarea, input')!;
    act(() => middle.focus());
    // Safari, by default, skips buttons on Tab: from a field it goes to the next field, outside the dialog.
    fireEvent.keyDown(middle, { key: 'Tab' });
    const [outside] = screen.getAllByRole('button', { name: 'Test run' });
    act(() => outside.focus());
    // Regression: only Tab on the first or last control was kept in, so focus escaped.
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(document.activeElement).toBe(close);
  });
});
