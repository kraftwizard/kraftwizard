/**
 * A step whose type the registry doesn't have (G-38): drawn as an "Unknown
 * step" with the ports its connections use, so the canvas never breaks; the
 * inspector says why it can't be edited, and test runs don't start.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../types';
import { leadRouting } from '../../test/fixtures';

afterEach(cleanup);

/** A lazily loaded dialog's first load, given time on a busy machine. */
const LOAD = { timeout: 5000 };

/** Lead routing with its condition replaced by a step from a plugin this app doesn't have, branching as the condition did. */
const withUnknown = (): WorkflowDefinition => {
  const d = leadRouting();
  d.nodes[1] = { id: 'check', type: 'acme.score', name: 'Score the lead', settings: { model: 'v2' }, x: 0, y: 130 };
  d.edges.push({ id: 'e4', from: 'check', to: 'tag', port: 'error' });
  return d;
};

describe('a step of an unknown type (G-38)', () => {
  it('draws as an unknown step, with the ports its connections use', () => {
    const { container } = render(<WorkflowBuilder definition={withUnknown()} />);
    const node = container.querySelector<HTMLElement>('.react-flow__node[data-id="check"]')!;
    expect(node.querySelector('.kwwb-node')!.classList.contains('is-unknown')).toBe(true);
    expect(node.textContent).toContain('Score the lead');
    expect(node.textContent).toContain('Unknown step: acme.score');
    // Named as one to a screen reader too.
    expect(node.getAttribute('aria-label')).toMatch(/^Score the lead, Unknown step: acme\.score/);
    const out = [...node.querySelectorAll('.react-flow__handle.source')].map((h) => h.getAttribute('data-handleid'));
    expect(out.sort()).toEqual(['error', 'false', 'true']);
    expect(node.querySelector('.react-flow__handle.target')).toBeTruthy();
    // The rest of the canvas is there.
    expect(container.querySelectorAll('.kwwb-node')).toHaveLength(4);
  });

  it('has no output ports when nothing leaves it, besides the error branch every step has', () => {
    const d = withUnknown();
    d.edges = d.edges.filter((e) => e.from !== 'check');
    const { container } = render(<WorkflowBuilder definition={d} />);
    const node = container.querySelector<HTMLElement>('.react-flow__node[data-id="check"]')!;
    expect([...node.querySelectorAll('.react-flow__handle.source')].map((h) => h.getAttribute('data-handleid'))).toEqual(['error']);
  });

  it('says in the inspector why it can’t be edited, and that it blocks test runs and publishing', () => {
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={withUnknown()} />);
    act(() => ref.current!.select('check'));
    const insp = within(screen.getByRole('complementary', { name: 'Step settings' }));
    expect(insp.getByText(/There’s no step type “acme\.score” here, so its settings can’t be edited\. It can’t be tested or published/)).toBeTruthy();
    // The checks flag it too.
    expect(ref.current!.validate()).toContainEqual(expect.objectContaining({ code: 'step.unknown', nodeId: 'check', level: 'error' }));
  });

  it('keeps a test run from starting', async () => {
    const onEvent = vi.fn();
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={withUnknown()} onEvent={onEvent} />);
    let record: unknown = 'not yet';
    await act(async () => {
      record = await ref.current!.testRun();
    });
    expect(record).toBeNull();
    expect(onEvent).not.toHaveBeenCalledWith('run:step', expect.anything());
    expect(screen.getByRole('region', { name: 'Test run' }).textContent).toMatch(/acme\.score/);
  });

  it('is found in the command palette by its type', async () => {
    const { container } = render(<WorkflowBuilder definition={withUnknown()} />);
    const canvas = container.querySelector<HTMLElement>('.kwwb-canvas')!;
    act(() => canvas.focus());
    act(() => void canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })));
    const dialog = await screen.findByRole('dialog', { name: 'Search and commands' }, LOAD);
    expect(within(dialog).getByRole('option', { name: /Score the lead Unknown step: acme\.score · check/ })).toBeTruthy();
  });
});
