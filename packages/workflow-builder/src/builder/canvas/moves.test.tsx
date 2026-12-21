/**
 * Moving without dragging (EMB-26, WCAG 2.5.7): Move on a step or a note,
 * then one click where it should go. The other drags' alternatives are
 * tested where they live: adding by click or Enter (library-chrome, LIB-02),
 * connecting with Connect to… (QuickAdd), moving with the arrow keys
 * (keyboard), and variables inserted with Insert variable (mapping).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../types';
import { leadRouting } from '../../test/fixtures';

afterEach(cleanup);

function setup() {
  const ref = createRef<WorkflowBuilderHandle>();
  const d = leadRouting();
  d.layout = { notes: [{ id: 'n1', text: 'Ask sales', x: 400, y: 0 }] };
  const utils = render(<WorkflowBuilder ref={ref} definition={d} />);
  const pane = () => utils.container.querySelector<HTMLElement>('.react-flow__pane')!;
  return { ref, pane, ...utils };
}

describe('moving without dragging (EMB-26)', () => {
  it('moves a step to where the next click on the canvas lands, as one undo step', () => {
    const { ref, pane, container } = setup();
    const tools = within(container.querySelector<HTMLElement>('.react-flow__node[data-id="tag"]')!);
    fireEvent.click(tools.getByRole('button', { name: 'Move Mark as personal' }));
    expect(container.querySelector('.kwwb-comparing')?.textContent).toMatch(/Click where “Mark as personal” should go/);
    fireEvent.click(pane(), { clientX: 620, clientY: 532 });
    const tag = ref.current!.getDefinition().nodes.find((n) => n.id === 'tag')!;
    expect([tag.x, tag.y]).not.toEqual([150, 260]);
    expect(container.querySelector('.kwwb-comparing')).toBeNull();
    act(() => ref.current!.undo());
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === 'tag')!.x).toBe(150);
  });

  it('moves a note the same way', () => {
    const { ref, pane } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Move note' }));
    fireEvent.click(pane(), { clientX: 300, clientY: 400 });
    expect(ref.current!.getDefinition().layout!.notes![0]).not.toMatchObject({ x: 400, y: 0 });
  });

  it('stops on Escape without moving anything', () => {
    const { ref, pane, container } = setup();
    fireEvent.click(within(container.querySelector<HTMLElement>('.react-flow__node[data-id="tag"]')!).getByRole('button', { name: /^Move/ }));
    fireEvent.keyDown(container.querySelector('.kwwb-canvas')!, { key: 'Escape' });
    expect(container.querySelector('.kwwb-comparing')).toBeNull();
    fireEvent.click(pane(), { clientX: 620, clientY: 532 });
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === 'tag')!.x).toBe(150);
  });
});
