import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { RunInspector } from './RunInspector';
import type { RunInspectorHandle } from './types';
import { INPUT, makeRuns, type TestRuns } from './test-records';
import { loaded } from '../test/lazy';

afterEach(cleanup);
let runs: TestRuns;
beforeAll(async () => {
  runs = await makeRuns();
});

describe('skip a failed step from the inspector (INS-10)', () => {
  it('opens an output editor checked against the step’s schema, and passes the output to onSkip', async () => {
    const onSkip = vi.fn().mockResolvedValue(undefined);
    const { container } = render(<RunInspector run={runs.failed} definition={runs.definition} permissions={{ actOnRuns: true }} onSkip={onSkip} />);
    fireEvent.click(container.querySelector('[data-run-act="skip"]')!);
    // The dialog loads with its first use.
    const dialog = await screen.findByRole('dialog', { name: /Skip/ });
    const output = within(dialog).getByLabelText('Output');
    const go = within(dialog).getByRole('button', { name: 'Skip and continue' });
    fireEvent.change(output, { target: { value: '{"messageId": 5}' } });
    expect(within(dialog).getByText(/messageId: should be string/)).toBeTruthy();
    expect((go as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(output, { target: { value: '{ not json' } });
    expect(within(dialog).getByText(/isn’t valid JSON/)).toBeTruthy();
    fireEvent.change(output, { target: { value: '{"messageId": "m-1", "accepted": ["ada@acme.com"]}' } });
    await act(async () => {
      fireEvent.click(go);
    });
    expect(onSkip).toHaveBeenCalledWith(runs.failed, { output: { messageId: 'm-1', accepted: ['ada@acme.com'] }, port: 'out' });
  });

  it('offers no Skip without onSkip, or on a run that didn’t fail', () => {
    const { container, rerender } = render(<RunInspector run={runs.failed} definition={runs.definition} permissions={{ actOnRuns: true }} />);
    expect(container.querySelector('[data-run-act="skip"]')).toBeNull();
    rerender(<RunInspector run={runs.succeeded} definition={runs.definition} permissions={{ actOnRuns: true }} onSkip={() => undefined} />);
    expect(container.querySelector('[data-run-act="skip"]')).toBeNull();
  });
});

describe('export a run (INS-09)', () => {
  it('exports the record, events and definition with the sensitive paths masked', () => {
    const ref = createRef<RunInspectorHandle>();
    const { container } = render(<RunInspector ref={ref} run={runs.failed} events={runs.failedEvents} definition={runs.definition} sensitive={['form.phone']} />);
    expect(container.querySelector('[data-run-act="export"]')).not.toBeNull();
    const out = ref.current!.exportRun()!;
    expect(out.schema).toBe('kw.run-export/1');
    expect(out.run.id).toBe(runs.failed.id);
    expect(out.events.length).toBe(runs.failedEvents.length);
    expect(out.definition?.id).toBe(runs.definition.id);
    expect((out.run.input as typeof INPUT).phone).toBe('[masked]');
    expect(JSON.stringify(out)).not.toContain(INPUT.phone);
  });
});

describe('parallel approvals (FLW-14)', () => {
  it('shows every pending wait, and decides the selected step’s approval when several wait', async () => {
    const both = {
      ...runs.waiting,
      status: 'waiting' as const,
      waiting: { id: 'w1', nodeId: 'email', kind: 'approval' as const, since: '2026-03-02T10:00:00Z', approver: 'ann' },
      waits: [
        { id: 'w1', nodeId: 'email', kind: 'approval' as const, since: '2026-03-02T10:00:00Z', approver: 'ann' },
        { id: 'w2', nodeId: 'tag', kind: 'approval' as const, since: '2026-03-02T10:00:00Z', approver: 'bob' },
      ],
    };
    const onDecide = vi.fn().mockResolvedValue(undefined);
    const ref = createRef<RunInspectorHandle>();
    const { container } = render(<RunInspector ref={ref} run={both} definition={runs.waitingDefinition} permissions={{ actOnRuns: true }} onDecide={onDecide} />);
    await loaded();
    expect(screen.getAllByText(/Waiting for ann/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Waiting for bob/).length).toBeGreaterThan(0);
    // Which approval isn't clear until a step is picked.
    expect(container.querySelector('[data-run-act="approve"]')).toBeNull();
    act(() => ref.current!.select('tag'));
    await act(async () => {
      fireEvent.click(container.querySelector('[data-run-act="approve"]')!);
    });
    expect(onDecide).toHaveBeenCalledWith(both, 'approved', undefined, 'tag');
  });
});

describe('runs that start runs (FLW-15)', () => {
  it('links a Run workflow step to the run it started, and a started run to its parent', async () => {
    const onOpenRun = vi.fn();
    const ref = createRef<RunInspectorHandle>();
    const rec = { ...runs.succeeded, parent: { runId: 'run_parent', nodeId: 'call', depth: 1 }, steps: { ...runs.succeeded.steps, email: { ...runs.succeeded.steps.email, childRunId: 'run_child' } } };
    render(<RunInspector ref={ref} run={rec} definition={runs.definition} onOpenRun={onOpenRun} />);
    await loaded();
    act(() => ref.current!.select('email'));
    fireEvent.click(screen.getByRole('button', { name: 'run_child' }));
    expect(onOpenRun).toHaveBeenCalledWith('run_child');
    fireEvent.click(screen.getByRole('tab', { name: 'Run' }));
    expect(screen.getByText('Started by run')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'run_parent' }));
    expect(onOpenRun).toHaveBeenLastCalledWith('run_parent');
  });
});

describe('approval rules (FLW-12)', () => {
  it('shows how many approvals a request still needs, and from whom', async () => {
    const rec = {
      ...runs.waiting,
      waiting: { ...runs.waiting.waiting!, approvers: ['ann', 'bob', 'cat'], rule: { kind: 'count' as const, required: 2 }, votes: [{ by: 'bob', decision: 'approved' as const, at: '2026-03-02T10:00:00Z' }] },
    };
    render(<RunInspector run={rec} definition={runs.waitingDefinition} />);
    await loaded();
    expect(screen.getAllByText(/1 of 2 approvals needed so far, from ann, bob, cat/).length).toBeGreaterThan(0);
  });
});

describe('run again on the current version (VER-14)', () => {
  it('offers it for a failed run, calls onRerun, and shows what a re-run repeats', async () => {
    const onRerun = vi.fn().mockResolvedValue(undefined);
    const { container, rerender } = render(<RunInspector run={runs.failed} definition={runs.definition} permissions={{ actOnRuns: true }} onRerun={onRerun} />);
    await act(async () => {
      fireEvent.click(container.querySelector('[data-run-act="rerun"]')!);
    });
    expect(onRerun).toHaveBeenCalledWith(runs.failed);
    rerender(<RunInspector run={runs.succeeded} definition={runs.definition} permissions={{ actOnRuns: true }} onRerun={onRerun} />);
    expect(container.querySelector('[data-run-act="rerun"]')).toBeNull();
    cleanup();
    render(<RunInspector run={{ ...runs.succeeded, rerunOf: { runId: 'run_old', version: 3, definitionHash: 'sha256:x' } }} definition={runs.definition} />);
    await loaded();
    fireEvent.click(screen.getByRole('tab', { name: 'Run' }));
    expect(screen.getByText('Re-run of (v3)')).toBeTruthy();
  });
});
