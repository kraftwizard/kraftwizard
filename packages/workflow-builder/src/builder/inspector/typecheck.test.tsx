import { afterEach, describe, expect, it } from 'vitest';
import { createRef } from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import { createStepRegistry, type StepManifest, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle } from '../types';
import { leadRouting } from '../../test/fixtures';
import { typeIssues } from './typecheck';

/** A host step with a number setting and a typed output. */
const score: StepManifest = {
  type: 'orbit.score',
  version: 1,
  label: 'Score lead',
  group: 'Actions',
  icon: 'box',
  description: 'Scores a lead.',
  ports: [{ id: 'out', label: '' }],
  settings: [
    { id: 'wf-points', name: 'points', type: 'number', props: { label: 'Points' } },
    { id: 'wf-note', name: 'note', type: 'text', props: { label: 'Note' } },
  ],
  output: { type: 'object', properties: { score: { type: 'number' }, grade: { type: 'string' } }, required: ['score'] },
};
const registry = createStepRegistry([score]);

const withScore = (settings: Record<string, unknown>): WorkflowDefinition => {
  const d = leadRouting();
  d.nodes.push({ id: 'score', type: 'orbit.score', name: 'Score lead', settings: {}, x: 0, y: 390 }, { id: 'use', type: 'orbit.score', name: 'Use score', settings, x: 0, y: 520 });
  d.edges.push({ id: 'e4', from: 'email', to: 'score' }, { id: 'e5', from: 'score', to: 'use' });
  return d;
};

afterEach(cleanup);

describe('references checked against output schemas', () => {
  it('warns when a number setting is mapped from text, not from a number (MAP-05)', () => {
    const bad = typeIssues(withScore({ points: '{{score.grade}}' }), registry);
    expect(bad).toEqual([expect.objectContaining({ code: 'type.mismatch', level: 'warning', nodeId: 'use', field: 'points', message: 'score.grade is text, but “Points” takes number' })]);
    expect(typeIssues(withScore({ points: '{{score.score}}' }), registry)).toEqual([]);
    // Mixed text renders as text anyway, and a text setting takes any type.
    expect(typeIssues(withScore({ points: 'about {{score.score}}', note: '{{score.score}}' }), registry)).toEqual([]);
  });

  it('warns when a path isn’t in the step’s output, which renders empty rather than failing (MAP-02)', () => {
    expect(typeIssues(withScore({ note: 'Grade {{score.grde}}' }), registry)).toEqual([expect.objectContaining({ code: 'ref.path', level: 'warning', field: 'note', message: 'score.grde is always empty: “Score lead” has no “grde”' })]);
    // An output that says it can have any field (a form trigger without its schema) isn't second-guessed.
    expect(typeIssues(withScore({ note: '{{form.anything}}' }), registry)).toEqual([]);
  });

  it('shows the warnings with the editor’s other problems', async () => {
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} registry={registry} definition={withScore({ points: '{{score.grade}}' })} />);
    await waitFor(() => expect(ref.current!.validate()).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'type.mismatch', nodeId: 'use', field: 'points', level: 'warning' })])));
  });
});
