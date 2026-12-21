/**
 * The canvas without a pointer (EMB-29): select and move steps from the
 * keyboard, and keys on a button act on the button.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle } from './types';
import { leadRouting } from '../test/fixtures';

afterEach(cleanup);

const setup = () => {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} chrome="full" onSave={async () => undefined} onPublish={async () => undefined} />);
  const node = (id: string) => utils.container.querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`)!;
  return { ref, node, ...utils };
};

describe('the canvas from the keyboard (EMB-29)', () => {
  // First in the file, so the overlays' chunks haven't loaded yet.
  it('moves focus into Quick add and the problems list once they have loaded', async () => {
    const def = leadRouting();
    def.nodes[2].settings = { subject: 'x' };
    const ref = createRef<WorkflowBuilderHandle>();
    const { container } = render(<WorkflowBuilder ref={ref} definition={def} />);
    act(() => ref.current!.select('email'));
    const step = container.querySelector<HTMLElement>('.react-flow__node[data-id="email"]')!;
    act(() => step.focus());
    fireEvent.keyDown(step, { key: 'Enter' });
    const quick = await screen.findByRole('dialog', { name: /Add a step/ });
    await waitFor(() => expect(quick.contains(document.activeElement)).toBe(true));
    expect(document.activeElement?.tagName).toBe('INPUT');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const status = screen.getByRole('button', { name: /needs attention/ });
    act(() => status.focus());
    fireEvent.click(status);
    const problems = await screen.findByRole('dialog', { name: 'Problems' });
    await waitFor(() => expect(problems.contains(document.activeElement)).toBe(true));
  });

  // Connections need measured handles, which jsdom can't give: their names and keys are checked in a real browser (scripts/smoke-test.mjs).
  it('names each step, in the editor’s language, and selects it with Enter', () => {
    const { node } = setup();
    expect(node('check').getAttribute('aria-label')).toBe('Is it a company?, If / else. Step 2 of 4');
    expect(node('check').getAttribute('aria-roledescription')).toBe('step');
    act(() => node('check').focus());
    fireEvent.keyDown(node('check'), { key: 'Enter' });
    expect(node('check').getAttribute('aria-label')).toBe('Is it a company?, If / else. Step 2 of 4. Selected');
  });

  it('saves arrow-key moves to the workflow, as one undo step', async () => {
    const { ref, node } = setup();
    act(() => ref.current!.select('tag'));
    const before = ref.current!.getDefinition().nodes.find((n) => n.id === 'tag')!.x!;
    act(() => node('tag').focus());
    for (let i = 0; i < 3; i++) fireEvent.keyDown(node('tag'), { key: 'ArrowRight' });
    await act(async () => new Promise((r) => setTimeout(r, 450)));
    const after = ref.current!.getDefinition().nodes.find((n) => n.id === 'tag')!.x!;
    expect(after).toBeGreaterThan(before);
    act(() => ref.current!.undo());
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === 'tag')!.x).toBe(before);
  });

  it('keeps focus in the editor after Delete removes the focused step, so the next shortcut still works', async () => {
    const { ref, node, container } = setup();
    act(() => ref.current!.select('tag'));
    act(() => node('tag').focus());
    fireEvent.keyDown(node('tag'), { key: 'Delete' });
    await act(async () => new Promise<void>((r) => requestAnimationFrame(() => r())));
    expect(ref.current!.getDefinition().nodes).toHaveLength(3);
    expect(container.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'z', ctrlKey: true });
    expect(ref.current!.getDefinition().nodes).toHaveLength(4);
  });

  it('puts focus on the canvas when the empty canvas is clicked', () => {
    const { container } = setup();
    fireEvent.click(container.querySelector('.react-flow__pane')!);
    expect(document.activeElement).toBe(container.querySelector('.kwwb-canvas'));
  });

  it('leaves the selection alone when Enter or Backspace is pressed on a toolbar button', async () => {
    const { ref, container } = setup();
    act(() => ref.current!.select('email'));
    const more = screen.getByRole('button', { name: 'More' });
    fireEvent.keyDown(more, { key: 'Backspace' });
    fireEvent.keyDown(more, { key: 'Enter' });
    expect(ref.current!.getDefinition().nodes).toHaveLength(4);
    expect(container.querySelector('#kwwb-quick-list')).toBeNull();
    // On the canvas, the same key does open Quick add.
    fireEvent.keyDown(container.querySelector('.react-flow')!, { key: 'Enter' });
    await waitFor(() => expect(container.querySelector('#kwwb-quick-list')).toBeTruthy());
  });

  it('names Save and Publish when their text is hidden, and announces toasts into a region that is already there', () => {
    const { container } = setup();
    expect(screen.getByRole('button', { name: 'Saved' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeTruthy();
    expect(container.querySelector('.kw-toasts[role="status"]')).toBeTruthy();
  });
});
