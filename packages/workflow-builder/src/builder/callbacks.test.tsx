/**
 * What the host hears and can do (G-36): every selection change, including
 * none; where a change came from, as often as the host wants; the handle's
 * history, selection, viewport and step methods; and a veto on deleting.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle, WorkflowBuilderProps } from './types';
import { leadRouting } from '../test/fixtures';
import { measureEverything } from '../test/measure';

// Sizes, so the canvas can pan and zoom.
beforeAll(measureEverything);
afterEach(cleanup);

function setup(props: Partial<WorkflowBuilderProps> = {}) {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} {...props} />);
  const region = () => utils.container.querySelector<HTMLElement>('.kwwb')!;
  const ids = () => ref.current!.getDefinition().nodes.map((n) => n.id);
  return { ref, region, ids, ...utils };
}
const sleep = (ms: number) => act(async () => new Promise<void>((r) => setTimeout(r, ms)));

describe('host callbacks and the handle (G-36)', () => {
  it('calls onSelect(null) whenever the selection empties: Escape, the empty canvas, and deleting the selected step', () => {
    const onSelect = vi.fn();
    const { ref, region, container } = setup({ onSelect });
    act(() => ref.current!.select('email'));
    fireEvent.keyDown(region(), { key: 'Escape' });
    expect(onSelect.mock.calls).toEqual([['email'], [null]]);
    act(() => ref.current!.select('tag'));
    fireEvent.click(container.querySelector('.react-flow__pane')!);
    act(() => ref.current!.select('check'));
    fireEvent.keyDown(region(), { key: 'Delete' });
    expect(onSelect.mock.calls).toEqual([['email'], [null], ['tag'], [null], ['check'], [null]]);
  });

  it('tells onChange where a change came from: the person, or a load', () => {
    const onChange = vi.fn();
    const { ref, region } = setup({ onChange });
    act(() => ref.current!.select('tag'));
    fireEvent.keyDown(region(), { key: 'Delete' });
    act(() => ref.current!.setDefinition(leadRouting()));
    act(() => ref.current!.undo());
    expect(onChange.mock.calls.map((c) => c[1])).toEqual([{ source: 'user' }, { source: 'load' }]);
  });

  it('calls onChange once a burst of edits settles, with changeDebounce', async () => {
    const onChange = vi.fn();
    const { ref } = setup({ onChange, changeDebounce: 40 });
    act(() => ref.current!.select('email'));
    const input = document.querySelector<HTMLInputElement>('.kwwb-name')!;
    for (const v of ['W', 'We', 'Wel']) fireEvent.change(input, { target: { value: v } });
    expect(onChange).not.toHaveBeenCalled();
    await sleep(80);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].nodes.find((n: { id: string }) => n.id === 'email').name).toBe('Wel');
    expect(onChange.mock.calls[0][1]).toEqual({ source: 'user' });
  });

  it('gives the history, the selection and the viewport through the handle', async () => {
    const { ref, region } = setup();
    expect(ref.current!.canUndo()).toBe(false);
    act(() => ref.current!.select('tag'));
    expect(ref.current!.getSelection()).toEqual(['tag']);
    fireEvent.keyDown(region(), { key: 'Delete' });
    expect(ref.current!.canUndo()).toBe(true);
    expect(ref.current!.getSelection()).toEqual([]);
    act(() => ref.current!.undo());
    expect(ref.current!.canRedo()).toBe(true);
    // jsdom runs no zoom transitions, so moving it is checked in a browser; here, the viewport is there to read and set.
    await sleep(30);
    expect(ref.current!.getViewport()).toEqual({ x: expect.any(Number), y: expect.any(Number), zoom: expect.any(Number) });
    expect(() => act(() => ref.current!.setViewport({ x: 40, y: -20, zoom: 1.5 }, { duration: 0 }))).not.toThrow();
  });

  it('adds, updates and removes steps through the handle, as undoable edits', () => {
    const { ref, ids } = setup();
    let id: string | null = null;
    act(() => {
      id = ref.current!.addStep('util.set', { after: 'tag' });
    });
    expect(id).toBeTruthy();
    expect(ref.current!.getDefinition().edges.some((e) => e.from === 'tag' && e.to === id)).toBe(true);
    act(() => {
      expect(ref.current!.updateStep(id!, { name: 'Remember', settings: { name: 'x', value: '1' } })).toBe(true);
    });
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === id)).toMatchObject({ name: 'Remember', settings: { name: 'x', value: '1' } });
    expect(ref.current!.updateStep('nope', { name: 'x' })).toBe(false);
    act(() => ref.current!.removeStep(id!));
    expect(ids()).toEqual(['form', 'check', 'email', 'tag']);
    // Not an allowed type: refused, as from the library.
    cleanup();
    const limited = setup({ allowedSteps: ['Triggers', 'Logic'] });
    act(() => {
      expect(limited.ref.current!.addStep('util.set')).toBeNull();
    });
  });

  it('lets onBeforeDelete veto deleting steps and connections, or allow it later', async () => {
    let answer: boolean | Promise<boolean> = false;
    const onBeforeDelete = vi.fn(() => answer);
    const { ref, region, ids } = setup({ onBeforeDelete });
    act(() => ref.current!.select('tag'));
    fireEvent.keyDown(region(), { key: 'Delete' });
    expect(onBeforeDelete).toHaveBeenLastCalledWith({ steps: [expect.objectContaining({ id: 'tag' })], edges: [expect.objectContaining({ id: 'e3' })] });
    expect(ids()).toContain('tag');
    let allow!: (ok: boolean) => void;
    answer = new Promise<boolean>((r) => (allow = r));
    fireEvent.keyDown(region(), { key: 'Delete' });
    expect(ids()).toContain('tag');
    await act(async () => allow(true));
    await waitFor(() => expect(ids()).not.toContain('tag'));
    answer = false;
    act(() => ref.current!.removeStep('email'));
    expect(ids()).toContain('email');
    expect(onBeforeDelete).toHaveBeenCalledTimes(3);
  });
});
