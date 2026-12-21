import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { RunRecord } from '@kraftwizard/workflow-core';
import { RunList } from './RunList';
import type { RunListHandle, RunListLoadRequest, RunListPage, RunListProps } from './types';
import { makeRuns, type TestRuns } from './test-records';

let runs: TestRuns;
let page1: RunRecord[];
let page2: RunRecord[];
beforeAll(async () => {
  runs = await makeRuns();
  page1 = [runs.succeeded, runs.failed];
  page2 = [{ ...runs.waiting, id: 'run_page2' }];
});
afterEach(cleanup);

const renderList = (props: Partial<RunListProps> = {}) => {
  const ref = createRef<RunListHandle>();
  const load = props.load ?? vi.fn(async (): Promise<RunListPage> => ({ runs: page1, next: null }));
  const utils = render(<RunList ref={ref} load={load} {...props} />);
  return { ref, load, ...utils };
};
const options = () => within(screen.getByRole('listbox')).getAllByRole('option');

describe('<RunList>', () => {
  it('loads the first page with the default filters and lists the runs', async () => {
    const { load } = renderList();
    expect(screen.getByText('Loading runs…')).toBeTruthy();
    await waitFor(() => expect(options()).toHaveLength(2));
    expect(load).toHaveBeenCalledWith({ status: 'all', mode: 'all', version: 'all', trigger: 'all', range: 'week', cursor: null });
    const first = within(options()[0]);
    expect(first.getByText(runs.succeeded.id)).toBeTruthy();
    expect(first.getByText('Succeeded')).toBeTruthy();
    expect(first.getByText('v3')).toBeTruthy();
    expect(first.getByText('Form submitted')).toBeTruthy();
    // Relative time, with the absolute time (and UTC) on hover.
    expect(options()[0].querySelector('time')!.getAttribute('title')).toMatch(/UTC$/);
    expect(within(options()[1]).getByText(/No handler is registered/)).toBeTruthy();
  });

  it('passes filters through to load', async () => {
    const { load } = renderList();
    await waitFor(() => expect(options()).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Failed' }));
    await waitFor(() => expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'failed', cursor: null })));
    fireEvent.change(screen.getByLabelText('Runs', { selector: 'select' }), { target: { value: 'test' } });
    await waitFor(() => expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'failed', mode: 'test' })));
    fireEvent.change(screen.getByLabelText('Version'), { target: { value: '3' } });
    await waitFor(() => expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ version: 3 })));
    fireEvent.change(screen.getByLabelText('Trigger'), { target: { value: 'trigger.form' } });
    fireEvent.change(screen.getByLabelText('When'), { target: { value: 'month' } });
    await waitFor(() =>
      expect(load).toHaveBeenLastCalledWith({ status: 'failed', mode: 'test', version: 3, trigger: 'trigger.form', range: 'month', cursor: null })
    );
  });

  it('loads more with the cursor', async () => {
    const load = vi.fn(async (r: RunListLoadRequest): Promise<RunListPage> => (r.cursor === 'c2' ? { runs: page2, next: null } : { runs: page1, next: 'c2' }));
    renderList({ load });
    await waitFor(() => expect(options()).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(options()).toHaveLength(3));
    expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: 'c2' }));
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('shows an error with Try again', async () => {
    const onError = vi.fn();
    const load = vi.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValue({ runs: page1, next: null });
    renderList({ load, onError });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Couldn’t load runs.'));
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ area: 'load' }));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(options()).toHaveLength(2));
  });

  it('says when no runs match', async () => {
    renderList({ load: async () => ({ runs: [], next: null }) });
    await waitFor(() => expect(screen.getByText('No runs match these filters.')).toBeTruthy());
  });

  it('inserts new runs and updates changed ones from subscribe, and unsubscribes on unmount', async () => {
    const unsub = vi.fn();
    let push: ((r: RunRecord) => void) | null = null;
    const { unmount } = renderList({
      subscribe: (onRecord) => {
        push = onRecord;
        return unsub;
      },
    });
    await waitFor(() => expect(options()).toHaveLength(2));
    expect(screen.getByText('Live')).toBeTruthy();
    const fresh: RunRecord = { ...runs.waiting, id: 'run_new', queuedAt: new Date().toISOString(), startedAt: new Date().toISOString() };
    act(() => push!(fresh));
    expect(options()).toHaveLength(3);
    expect(within(options()[0]).getByText('run_new')).toBeTruthy();
    act(() => push!({ ...fresh, status: 'succeeded', waiting: undefined, endedAt: new Date().toISOString() }));
    expect(options()).toHaveLength(3);
    expect(within(options()[0]).getByText('Succeeded')).toBeTruthy();
    unmount();
    expect(unsub).toHaveBeenCalledTimes(1);
  });

  it('highlights the selected run and opens runs from the keyboard', async () => {
    const onOpen = vi.fn();
    const { ref } = renderList({ onOpen, selectedId: runs.failed.id });
    await waitFor(() => expect(options()).toHaveLength(2));
    expect(screen.getByRole('listbox', { name: 'Runs' })).toBeTruthy();
    expect(options()[1].getAttribute('aria-selected')).toBe('true');
    expect(options()[1].classList.contains('is-sel')).toBe(true);
    expect(options()[0].tabIndex).toBe(0);
    expect(options()[1].tabIndex).toBe(-1);

    options()[0].focus();
    fireEvent.keyDown(options()[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(options()[1]);
    fireEvent.keyDown(options()[1], { key: 'Enter' });
    expect(onOpen).toHaveBeenCalledWith(runs.failed);
    fireEvent.keyDown(options()[1], { key: 'Home' });
    expect(document.activeElement).toBe(options()[0]);

    fireEvent.click(options()[0]);
    expect(onOpen).toHaveBeenLastCalledWith(runs.succeeded);
    expect(options()[0].getAttribute('aria-selected')).toBe('true');

    act(() => ref.current!.select(runs.failed.id));
    expect(options()[1].getAttribute('aria-selected')).toBe('true');
  });

  it('reloads through the handle', async () => {
    const { ref, load } = renderList();
    await waitFor(() => expect(options()).toHaveLength(2));
    act(() => ref.current!.reload());
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  });
});

describe('the host’s permissions and context (EMB-07, EMB-11)', () => {
  it('shows no runs, and never calls load or subscribe, without view runs', async () => {
    const subscribe = vi.fn();
    const { ref, load } = renderList({ subscribe, permissions: { viewRuns: false } });
    expect(screen.getByRole('status').textContent).toContain('You don’t have access to runs.');
    act(() => ref.current!.reload());
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(load).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.queryByText('Loading runs…')).toBeNull();
  });

  it('passes the tenant and user context to load and subscribe', async () => {
    const context = { tenantId: 'acme', userId: 'u_ada', region: 'eu' };
    const subscribe = vi.fn(() => undefined);
    const { load } = renderList({ subscribe, context });
    await waitFor(() => expect(options()).toHaveLength(2));
    expect(load).toHaveBeenCalledWith({ status: 'all', mode: 'all', version: 'all', trigger: 'all', range: 'week', cursor: null, context });
    expect(subscribe).toHaveBeenCalledWith(expect.any(Function), context);
  });

  it('passes undefined without a context, so existing loaders keep working', async () => {
    const subscribe = vi.fn(() => undefined);
    const { load } = renderList({ subscribe });
    await waitFor(() => expect(options()).toHaveLength(2));
    expect((load as ReturnType<typeof vi.fn>).mock.calls[0][0]).toHaveProperty('context', undefined);
    expect(subscribe).toHaveBeenCalledWith(expect.any(Function), undefined);
  });

  it('loads again for another tenant, not for a new object with the same one', async () => {
    const load = vi.fn(async (): Promise<RunListPage> => ({ runs: page1, next: null }));
    const { rerender } = render(<RunList load={load} context={{ tenantId: 'acme' }} />);
    await waitFor(() => expect(options()).toHaveLength(2));
    rerender(<RunList load={load} context={{ tenantId: 'acme' }} />);
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(load).toHaveBeenCalledTimes(1);
    rerender(<RunList load={load} context={{ tenantId: 'globex' }} />);
    await waitFor(() => expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ context: { tenantId: 'globex' }, cursor: null })));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('shows a run’s error in the list’s language by its code, with the message as written on hover (EMB-21)', async () => {
    const failed = { ...runs.failed, id: 'run_es', error: { code: 'http.redirects', message: 'Too many redirects' } } as RunRecord;
    renderList({ locale: 'es', load: async () => ({ runs: [failed] }) });
    const error = await screen.findByText('Demasiadas redirecciones');
    expect(error.getAttribute('title')).toBe('Too many redirects');
  });

  it('shows runs the pause switch holds apart from runs paused by hand (RUN-16)', async () => {
    const byHand = { ...runs.waiting, id: 'run_hand', status: 'paused' } as RunRecord;
    const held = { ...runs.waiting, id: 'run_held', status: 'paused' } as RunRecord;
    renderList({ load: async () => ({ runs: [byHand, held], held: ['run_held'] }) });
    await waitFor(() => expect(options()).toHaveLength(2));
    expect(within(options()[0]).getByText('Paused')).toBeTruthy();
    expect(within(options()[1]).getByText('Held')).toBeTruthy();
    expect(options()[1].getAttribute('aria-label')).toBe('Held, run_held');
  });

  it('shows a run the runtime marks held as Held, with no list from the host (RUN-16)', async () => {
    const held = { ...runs.waiting, id: 'run_held', status: 'paused', held: true } as RunRecord;
    renderList({ load: async () => ({ runs: [held] }) });
    await waitFor(() => expect(options()).toHaveLength(1));
    expect(within(options()[0]).getByText('Held')).toBeTruthy();
  });
});
