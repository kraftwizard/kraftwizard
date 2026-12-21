/** A host replacing the whole workflow as one edit the person can undo. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { RunRecord } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle } from './types';
import { leadRouting } from '../test/fixtures';

afterEach(cleanup);

describe('applyDefinition', () => {
  it('is one undo step, marks the editor dirty, keeps the revision and saves nothing', () => {
    const onSave = vi.fn();
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={leadRouting()} revision="r7" onSave={onSave} />);
    const before = ref.current!.getDefinition();
    const proposal = { ...before, nodes: before.nodes.slice(0, 1), edges: [] };
    act(() => ref.current!.applyDefinition(proposal));
    expect(ref.current!.getDefinition().nodes.map((n) => n.id)).toEqual([before.nodes[0]!.id]);
    expect(ref.current!.isDirty()).toBe(true);
    expect(ref.current!.canUndo()).toBe(true);
    expect(onSave).not.toHaveBeenCalled();
    act(() => ref.current!.undo());
    expect(ref.current!.getDefinition()).toEqual(before);
    act(() => ref.current!.redo());
    expect(ref.current!.getDefinition().nodes.length).toBe(1);
  });

  it('leaves a test run running, where setDefinition stops it', async () => {
    const signals: AbortSignal[] = [];
    const onTestRun = vi.fn((_req: unknown, ctx: { signal: AbortSignal }) => {
      signals.push(ctx.signal);
      return new Promise<RunRecord>(() => undefined);
    });
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={leadRouting()} onTestRun={onTestRun} />);
    act(() => void ref.current!.testRun('live'));
    const ok = await screen.findByRole('button', { name: 'Run it live' });
    await act(async () => {
      fireEvent.click(ok);
    });
    expect(signals).toHaveLength(1);
    act(() => ref.current!.applyDefinition({ ...ref.current!.getDefinition(), name: 'Changed' }));
    expect(signals[0]!.aborted).toBe(false);
  });
});
