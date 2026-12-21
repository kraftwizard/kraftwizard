/**
 * The canvas and React Flow's own state, in the order a loaded browser
 * delivers them. React Flow's measurements arrive at a lower priority than an
 * edit. When one was still waiting as an edit changed the steps, the canvas
 * lost the edit: it copied the workflow's steps into its state while
 * rendering, and React doesn't replay such an update over one it skipped. So
 * a step Undo brought back wasn't drawn (editing.spec.ts:68 and :84), and a
 * deleted one stayed, selected, for React Flow to report, which looped until
 * React gave up with "Maximum update depth exceeded" (:84).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement, createRef, startTransition } from 'react';
import { cleanup, render } from '@testing-library/react';
import type { NodeChange } from '@xyflow/react';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../types';
import { leadRouting } from '../../test/fixtures';

const seen = vi.hoisted(() => ({ onNodesChange: null as ((changes: NodeChange[]) => void) | null }));

vi.mock('@xyflow/react', async (original) => {
  const rf = await original<typeof import('@xyflow/react')>();
  return {
    ...rf,
    ReactFlow: (p: Parameters<typeof rf.ReactFlow>[0]) => {
      seen.onNodesChange = (p.onNodesChange as typeof seen.onNodesChange) ?? null;
      return createElement(rf.ReactFlow, p);
    },
  };
});

afterEach(cleanup);

function setup() {
  const ref = createRef<WorkflowBuilderHandle>();
  const { container } = render(<WorkflowBuilder ref={ref} definition={leadRouting()} />);
  const drawn = () => [...container.querySelectorAll('.react-flow__node')].map((e) => e.getAttribute('data-id'));
  const without = (id: string) => {
    const d = ref.current!.getDefinition();
    ref.current!.applyDefinition({ ...d, nodes: d.nodes.filter((n) => n.id !== id), edges: d.edges.filter((e) => e.from !== id && e.to !== id) });
  };
  const remove = (id: string) => act(() => without(id));
  return { ref, drawn, remove, without };
}

describe("React Flow's measurements", () => {
  it('keep a step that Undo brings back while one is still waiting', () => {
    const { ref, drawn, remove } = setup();
    remove('tag');
    expect(drawn()).not.toContain('tag');

    act(() => {
      // A measurement at a lower priority than the undo, as React Flow's arrive.
      startTransition(() => seen.onNodesChange!([{ type: 'dimensions', id: 'form', dimensions: { width: 240, height: 72 } }]));
      ref.current!.undo();
    });
    expect(ref.current!.getDefinition().nodes.map((n) => n.id)).toContain('tag');
    expect(drawn()).toContain('tag');
  });

  it('let a deleted step go while one is still waiting', () => {
    const { drawn, without } = setup();
    act(() => {
      startTransition(() => seen.onNodesChange!([{ type: 'dimensions', id: 'form', dimensions: { width: 240, height: 72 } }]));
      without('tag');
    });
    expect(drawn()).not.toContain('tag');
  });

  it('are kept for a step that did not change', () => {
    const { drawn } = setup();
    act(() => seen.onNodesChange!([{ type: 'position', id: 'form', position: { x: 40, y: 20 } }]));
    expect(drawn()).toEqual(expect.arrayContaining(['form', 'check', 'email', 'tag']));
    const form = document.querySelector<HTMLElement>('.react-flow__node[data-id="form"]')!;
    expect(form.style.transform).toMatch(/translate\(40px, ?20px\)/);
  });
});
