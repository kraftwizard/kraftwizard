import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { RunRecord } from '@kraftwizard/workflow-core';
import { RunInspector } from './RunInspector';
import type { RunInspectorHandle, RunInspectorProps } from './types';
import { INPUT, makeRuns, type TestRuns } from './test-records';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { loaded } from '../test/lazy';

let runs: TestRuns;
beforeAll(async () => {
  runs = await makeRuns();
});
afterEach(cleanup);

/** Renders the inspector and waits for its side panel, which loads lazily (G-37). */
const renderInspector = async (props: Partial<RunInspectorProps> = {}) => {
  const ref = createRef<RunInspectorHandle>();
  const utils = render(<RunInspector ref={ref} run={runs.succeeded} definition={runs.definition} {...props} />);
  await loaded();
  return { ref, ...utils };
};
const toolbar = () => screen.getByRole('toolbar', { name: 'Run' });
const node = (container: HTMLElement, id: string) => container.querySelector(`.kwwb-node[data-id="${id}"]`)!;

describe('<RunInspector>', () => {
  it('shows the run header: status, ID, version and mode, in a scoped root', async () => {
    const { container } = await renderInspector();
    expect(container.firstElementChild?.classList.contains('kw-root')).toBe(true);
    expect(container.querySelector('.kwwb.kwwb-inspect')).toBeTruthy();
    const bar = within(toolbar());
    expect(bar.getByText('Succeeded')).toBeTruthy();
    expect(bar.getByText('v3')).toBeTruthy();
    expect(bar.getByText(runs.succeeded.id)).toBeTruthy();
    expect(bar.getByText('Test · dry')).toBeTruthy();
    const time = toolbar().querySelector('time')!;
    expect(time.getAttribute('title')).toMatch(/UTC$/);
  });

  it('draws the run on its version’s canvas: step statuses and the path taken', async () => {
    const { container } = await renderInspector();
    expect(container.querySelectorAll('.kwwb-node')).toHaveLength(4);
    expect(node(container, 'form').classList.contains('is-success')).toBe(true);
    expect(node(container, 'email').classList.contains('is-success')).toBe(true);
    expect(node(container, 'tag').classList.contains('is-skipped')).toBe(true);
    // Read-only: no step tools, no "+" on connections.
    expect(container.querySelector('.kwwb-node-tools')).toBeNull();
    expect(container.querySelector('.kwwb-edge-add')).toBeNull();
  });

  it('marks the failed step on the canvas, and shows its error in the Step tab', async () => {
    const { container } = await renderInspector({ run: runs.failed, stepId: 'email' });
    expect(node(container, 'email').classList.contains('is-error')).toBe(true);
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByRole('alert').textContent).toContain('No handler is registered for email.send');
    expect(within(panel).getByText('gave up')).toBeTruthy();
  });

  it('shows the selected step’s input and output, with sensitive paths masked', async () => {
    await renderInspector({ stepId: 'email', sensitive: ['form.phone'] });
    const panel = screen.getByRole('tabpanel');
    expect(screen.getByRole('tab', { name: 'Step' }).getAttribute('aria-selected')).toBe('true');
    const input = within(panel).getByLabelText('Input').textContent!;
    expect(input).toContain('ada@acme.com');
    expect(input).toContain('•••• personal data');
    expect(input).not.toContain('555-0100');
    expect(within(panel).getByLabelText('Output').textContent).toContain('sample-01@mail.example');

    fireEvent.click(screen.getByRole('tab', { name: 'Run' }));
    const runInput = within(screen.getByRole('tabpanel')).getByLabelText('Trigger input').textContent!;
    expect(runInput).not.toContain('555-0100');
    expect(runInput).toContain('Acme');
  });

  it('says why a step was skipped', async () => {
    await renderInspector({ stepId: 'tag' });
    expect(within(screen.getByRole('tabpanel')).getByText(/took another branch/)).toBeTruthy();
  });

  it('hides run actions without the permission or the callback, and calls the callback with the record', async () => {
    const onRetry = vi.fn();
    const { unmount } = await renderInspector({ run: runs.failed, onRetry, permissions: { actOnRuns: false } });
    expect(screen.queryByRole('button', { name: 'Retry from failed step' })).toBeNull();
    unmount();

    const r2 = await renderInspector({ run: runs.failed, onCancel: vi.fn() });
    expect(screen.queryByRole('button', { name: 'Retry from failed step' })).toBeNull();
    // A failed run is over: no Cancel either.
    expect(screen.queryByRole('button', { name: 'Cancel run' })).toBeNull();
    r2.unmount();

    const running: RunRecord = { ...runs.failed, status: 'running', error: undefined, endedAt: undefined };
    onRetry.mockResolvedValue(running);
    await renderInspector({ run: runs.failed, onRetry, onCancel: vi.fn() });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Retry from failed step' }));
    });
    expect(onRetry).toHaveBeenCalledWith(runs.failed);
    // The returned record is shown at once.
    expect(within(toolbar()).getByText('Running')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Retry from failed step' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel run' })).toBeTruthy();
  });

  it('shows an action that fails, without throwing', async () => {
    const onError = vi.fn();
    const onCancel = vi.fn().mockRejectedValue(new Error('The run already finished'));
    await renderInspector({ run: runs.waiting, definition: runs.waitingDefinition, onCancel, onError });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cancel run' }));
    });
    expect(screen.getByRole('alert').textContent).toContain('The run already finished');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ area: 'run:cancel' }));
    expect(within(toolbar()).getByText('Waiting')).toBeTruthy();
  });

  it('offers Approve and Reject while the run waits for an approval', async () => {
    const onDecide = vi.fn().mockReturnValue(undefined);
    const { container } = await renderInspector({ run: runs.waiting, definition: runs.waitingDefinition, onDecide });
    expect(node(container, 'email').querySelector('.kwwb-ms.is-waiting')).toBeTruthy();
    expect(screen.getByText('Waiting for sam@acme.com')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    });
    expect(onDecide).toHaveBeenCalledWith(runs.waiting, 'approved');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    });
    expect(onDecide).toHaveBeenLastCalledWith(runs.waiting, 'rejected');
  });

  it('has no Approve or Reject without onDecide', async () => {
    await renderInspector({ run: runs.waiting, definition: runs.waitingDefinition });
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });

  it('follows live updates from subscribe, and unsubscribes on unmount', async () => {
    const unsub = vi.fn();
    let push: ((r: RunRecord) => void) | null = null;
    const subscribe = vi.fn((_id: string, onRecord: (r: RunRecord) => void) => {
      push = onRecord;
      return unsub;
    });
    const { container, unmount } = await renderInspector({ run: runs.waiting, definition: runs.waitingDefinition, subscribe });
    expect(subscribe).toHaveBeenCalledWith(runs.waiting.id, expect.any(Function), undefined);
    expect(within(toolbar()).getByText('Live')).toBeTruthy();
    const done: RunRecord = {
      ...runs.waiting,
      status: 'succeeded',
      waiting: undefined,
      endedAt: new Date().toISOString(),
      steps: { ...runs.waiting.steps, email: { ...runs.waiting.steps.email, status: 'succeeded', port: 'approved' } },
    };
    act(() => push!(done));
    expect(within(toolbar()).getByText('Succeeded')).toBeTruthy();
    expect(node(container, 'email').classList.contains('is-success')).toBe(true);
    // Another run's record is ignored.
    act(() => push!({ ...done, id: 'run_other', status: 'failed' }));
    expect(within(toolbar()).getByText('Succeeded')).toBeTruthy();
    unmount();
    expect(unsub).toHaveBeenCalledTimes(1);
  });

  it('selects a step from the timeline and reports it through onSelect', async () => {
    const onSelect = vi.fn();
    await renderInspector({ run: runs.failed, events: runs.failedEvents, onSelect });
    fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }));
    const panel = within(screen.getByRole('tabpanel'));
    expect(panel.getAllByText(/No handler is registered/).length).toBeGreaterThan(0);
    fireEvent.click(panel.getAllByRole('button', { name: 'Welcome email' })[0]);
    expect(onSelect).toHaveBeenCalledWith('email');
    expect(screen.getByRole('tab', { name: 'Step' }).getAttribute('aria-selected')).toBe('true');
  });

  it('selects a step clicked on the canvas and reports it through onSelect', async () => {
    const onSelect = vi.fn();
    const { container } = await renderInspector({ onSelect });
    fireEvent.click(node(container, 'check'));
    expect(onSelect).toHaveBeenCalledWith('check');
    expect(within(screen.getByRole('tabpanel')).getByText('Is it a company?')).toBeTruthy();
  });

  it('names a limit the run reached on the timeline, as a failure (RUN-37)', async () => {
    const last = runs.failedEvents[runs.failedEvents.length - 1];
    const limit = { ...last, id: `${last.id}_limit`, type: 'limit.reached' as const, message: 'The list has 2000 items; this For each takes at most 1000', data: { limit: 'loopItems' } };
    await renderInspector({ run: runs.failed, events: [...runs.failedEvents, limit] });
    fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }));
    const item = within(screen.getByRole('list', { name: 'Timeline' })).getByText('Limit reached').closest('li')!;
    expect(item.className).toContain('is-bad');
  });

  it('tells a run the pause switch held from one paused by hand, on the timeline (RUN-16)', async () => {
    const last = runs.failedEvents[runs.failedEvents.length - 1];
    const paused = (by: string, n: number) => ({ ...last, id: `${last.id}_p${n}`, type: 'run.paused' as const, nodeId: undefined, data: { by } });
    await renderInspector({ run: { ...runs.failed, status: 'paused' } as RunRecord, events: [...runs.failedEvents, paused('switch', 1), paused('ana', 2)] });
    fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }));
    const list = within(screen.getByRole('list', { name: 'Timeline' }));
    expect(list.getByText('Held by the pause switch')).toBeTruthy();
    expect(list.getByText('Paused')).toBeTruthy();
  });

  it('shows the run’s and the step’s errors in the inspector’s language, with the message as written (EMB-21)', async () => {
    const failed = structuredClone(runs.failed);
    const err = { code: 'step.template', message: 'A setting couldn’t be worked out: x is not defined' };
    failed.error = { ...failed.error!, ...err };
    const step = failed.steps[failed.error.nodeId!];
    step.attempts = step.attempts.map((a) => ({ ...a, error: { ...err, retryable: false } }));
    await renderInspector({ run: failed, stepId: failed.error.nodeId, locale: 'es' });
    const panel = screen.getByRole('tabpanel');
    const alert = within(panel).getByRole('alert');
    await waitFor(() => expect(alert.textContent).toContain('No se ha podido calcular un ajuste'));
    // The message says more than the string: it stays, on a line of its own.
    expect(alert.textContent).toContain('x is not defined');
  });

  it('builds a timeline from the record when there are no events', async () => {
    await renderInspector({ run: runs.failed });
    fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }));
    const items = within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem');
    expect(items.length).toBeGreaterThan(4);
    expect(items[items.length - 1].className).toContain('is-bad');
  });

  it('keeps sensitive fields masked in the input it passes to onUseInput (TST-07)', async () => {
    const onUseInput = vi.fn();
    await renderInspector({ onUseInput, sensitive: ['form.phone'] });
    fireEvent.click(within(toolbar()).getByRole('button', { name: 'Test with this input' }));
    expect(onUseInput).toHaveBeenCalledWith({ ...INPUT, phone: '•••• personal data' }, runs.succeeded);
  });

  it('passes the run’s input to onUseInput', async () => {
    const onUseInput = vi.fn();
    await renderInspector({ onUseInput });
    fireEvent.click(within(toolbar()).getByRole('button', { name: 'Test with this input' }));
    expect(onUseInput).toHaveBeenCalledWith(INPUT, runs.succeeded);
  });

  it('switches runs through the handle', async () => {
    const { ref } = await renderInspector();
    act(() => ref.current!.setRun(runs.failed));
    expect(within(toolbar()).getByText('Failed')).toBeTruthy();
    act(() => ref.current!.select('email'));
    expect(within(screen.getByRole('tabpanel')).getByRole('alert')).toBeTruthy();
  });

  it('moves between tabs with the arrow keys', async () => {
    await renderInspector();
    const step = screen.getByRole('tab', { name: 'Step' });
    fireEvent.keyDown(step, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Timeline' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(step, { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Run' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('the host’s permissions and context (EMB-07, EMB-11)', () => {
  it('shows nothing of the run, and never subscribes or loads outputs, without view runs', async () => {
    const subscribe = vi.fn();
    const loadOutput = vi.fn();
    const ref = createRef<RunInspectorHandle>();
    const { container } = render(
      <RunInspector ref={ref} run={runs.waiting} definition={runs.waitingDefinition} stepId="email" permissions={{ viewRuns: false }} subscribe={subscribe} loadOutput={loadOutput} onCancel={vi.fn()} />
    );
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(screen.getByRole('status').textContent).toContain('You don’t have access to runs.');
    expect(container.textContent).not.toContain(runs.waiting.id);
    expect(container.textContent).not.toContain(INPUT.email);
    expect(container.querySelector('.kwwb-node')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel run' })).toBeNull();
    expect(subscribe).not.toHaveBeenCalled();
    expect(loadOutput).not.toHaveBeenCalled();
    // The handle gives nothing away either.
    expect(ref.current!.exportRun()).toBeNull();
    act(() => ref.current!.setRun(runs.failed));
    expect(container.textContent).not.toContain(runs.failed.id);
  });

  it('passes the tenant and user context to subscribe', async () => {
    const context = { tenantId: 'acme', userId: 'u_ada' };
    const subscribe = vi.fn(() => undefined);
    await renderInspector({ run: runs.waiting, definition: runs.waitingDefinition, subscribe, context });
    expect(subscribe).toHaveBeenCalledWith(runs.waiting.id, expect.any(Function), context);
  });

  it('subscribes again for another tenant, not for a new object with the same one', () => {
    const unsub = vi.fn();
    const subscribe = vi.fn(() => unsub);
    const { rerender } = render(<RunInspector run={runs.waiting} definition={runs.waitingDefinition} subscribe={subscribe} context={{ tenantId: 'acme' }} />);
    rerender(<RunInspector run={runs.waiting} definition={runs.waitingDefinition} subscribe={subscribe} context={{ tenantId: 'acme' }} />);
    expect(subscribe).toHaveBeenCalledTimes(1);
    rerender(<RunInspector run={runs.waiting} definition={runs.waitingDefinition} subscribe={subscribe} context={{ tenantId: 'globex' }} />);
    expect(unsub).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenLastCalledWith(runs.waiting.id, expect.any(Function), { tenantId: 'globex' });
  });

  it('passes the context to loadOutput', async () => {
    const context = { tenantId: 'acme', userId: 'u_ada' };
    const loadOutput = vi.fn(async () => ({ big: true }));
    const run: RunRecord = { ...runs.succeeded, steps: { ...runs.succeeded.steps, email: { ...runs.succeeded.steps.email, output: undefined, outputRef: 'blob_1' } } };
    await renderInspector({ run, stepId: 'email', loadOutput, context });
    fireEvent.click(await screen.findByRole('button', { name: 'Load output' }));
    await screen.findByText(/"big": true/);
    expect(loadOutput).toHaveBeenCalledWith({ runId: run.id, stepId: 'email', ref: 'blob_1', context });
  });
});

describe('hydration (G-37)', () => {
  it('hydrates server HTML without a mismatch, then loads the side panel', async () => {
    const element = () => <RunInspector run={runs.failed} definition={runs.definition} stepId="email" />;
    const html = renderToString(element());
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.append(container);
    const recoverable = vi.fn();
    try {
      const root = await act(async () => hydrateRoot(container, element(), { onRecoverableError: recoverable }));
      expect(recoverable).not.toHaveBeenCalled();
      expect(error.mock.calls.map((c) => String(c[0])).filter((m) => /did not match|hydrat/i.test(m))).toEqual([]);
      await loaded();
      expect(within(container).getByRole('tabpanel').textContent).toContain('No handler is registered for email.send');
      act(() => root.unmount());
    } finally {
      error.mockRestore();
      container.remove();
    }
  });
});
