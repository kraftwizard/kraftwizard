/**
 * A large workflow stays quick to edit (G-19): a keystroke in a step's name
 * redraws that step, not all of them, and the checks wait until typing stops.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle } from './types';

afterEach(cleanup);

/** A trigger and a chain of `n - 1` Set steps. */
function chain(n: number): WorkflowDefinition {
  const nodes: WorkflowDefinition['nodes'] = [{ id: 'form', type: 'trigger.form', name: 'Start', settings: { form: 'contact' }, x: 0, y: 0 }];
  const edges: WorkflowDefinition['edges'] = [];
  for (let i = 1; i < n; i++) {
    nodes.push({ id: `s${i}`, type: 'util.set', name: `Set ${i}`, settings: { name: `v${i}`, value: `value ${i}` }, x: 0, y: i * 130 });
    edges.push({ id: `e${i}`, from: i === 1 ? 'form' : `s${i - 1}`, to: `s${i}` });
  }
  return { id: 'wf_big', schemaVersion: 1, name: 'Big', nodes, edges };
}

/**
 * The budget for one keystroke at 500 steps, in jsdom with React's
 * development build, where every step is drawn: the fastest of twenty, so a
 * busy CI machine's other jobs, which can make the slowest five times as
 * long, decide it as little as they can. On a developer laptop a keystroke
 * took 165–190 ms before G-19 and takes 18–25 ms now, 40–70 ms when the
 * machine is busy. 100 ms leaves a slower CI machine room, and the old code
 * fails it on a fast one. A run that misses it is tried again, twice. It runs
 * on its own (`npm run test:perf`), never beside other test files.
 */
const KEYSTROKE_MS = 100;

describe('a large workflow (G-19)', () => {
  it(`takes a keystroke in a step's name in under ${KEYSTROKE_MS} ms at 500 steps`, { retry: 2 }, async () => {
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={chain(500)} />);
    act(() => ref.current!.select('s250'));
    const input = document.querySelector<HTMLInputElement>('.kwwb-name')!;
    // Warm up, so the first keystroke's one-off costs don't count.
    for (let k = 0; k < 3; k++) fireEvent.change(input, { target: { value: `Warm ${k}` } });
    const times: number[] = [];
    for (let k = 0; k < 20; k++) {
      const start = performance.now();
      fireEvent.change(input, { target: { value: `Name ${k}` } });
      times.push(performance.now() - start);
    }
    const fastest = Math.min(...times);
    expect(fastest, `a keystroke at 500 steps took ${fastest.toFixed(1)} ms`).toBeLessThan(KEYSTROKE_MS);
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === 's250')!.name).toBe('Name 19');
    expect(document.querySelector('[data-id="s250"] .kwwb-node-text b')?.textContent).toBe('Name 19');
    // Once typing stops, the checks and the unsaved flag catch up.
    expect(ref.current!.isDirty()).toBe(true);
    expect(ref.current!.validate()).toEqual([]);
  });
});
