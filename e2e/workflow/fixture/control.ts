import type { RunRecord, WorkflowDefinition } from '@kraftwizard/workflow-core';

/**
 * What the specs steer and read on the fixture page, as `window.fixture`:
 * how the next `onSave` answers, and every call it got.
 */
export interface FixtureControl {
  /** How the next save answers: at once, only when `release()` is called, or with a conflict. */
  nextSave: 'ok' | 'hold' | 'conflict';
  /** Every `onSave` call, with a copy of the definition it was given. */
  saves: Array<{ definition: WorkflowDefinition; baseRevision: string | number | null; force: boolean }>;
  /** Answers a held save. */
  release: () => void;
  /** Every `onPublish` call's note, with `?publish=1`. */
  publishes: string[];
}

/** The small workflow the editor opens with: a manual start and one step after it. */
export const smallWorkflow = (): WorkflowDefinition => ({
  id: 'wf_e2e',
  schemaVersion: 1,
  name: 'Greet a lead',
  nodes: [
    { id: 'start', type: 'trigger.manual', name: 'Start', settings: {}, x: 0, y: 0 },
    { id: 'greet', type: 'util.set', name: 'Remember the greeting', settings: { name: 'greeting', value: 'Hello' }, x: 0, y: 130 },
  ],
  edges: [{ id: 'e1', from: 'start', to: 'greet' }],
});

/** A failed run of the small workflow, for the run inspector's page. */
export const failedRun = (): RunRecord => ({
  id: 'run_01J8ZQ4M7X2K9TQ5R3VN6W8YBD',
  tenantId: 'acme',
  workflowId: 'wf_e2e',
  version: 12,
  definitionHash: 'sha256:0',
  schemaVersion: 1,
  mode: 'production',
  status: 'failed',
  input: { name: 'Ada' },
  trigger: { nodeId: 'start', type: 'trigger.manual' },
  queuedAt: '2026-11-02T10:00:00.000Z',
  startedAt: '2026-11-02T10:00:01.000Z',
  endedAt: '2026-11-02T10:00:02.000Z',
  activeMs: 1000,
  steps: {},
  error: { code: 'step.failed', message: 'The step failed' },
});
