// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore } from './store';

/**
 * The autosaved draft over a form the host opens (F-21).
 *
 * The README's own example — `storageKey` with `initialSchema` — never
 * restored a draft: it was read only when the host opened no form, so a
 * reload lost every unsaved edit. And a restored draft was never reported
 * through `onChange`, so a host saving on it kept the form it had.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
});

const KEY = 'drafts:alice:contact';
const form: FormSchema = {
  id: 'contact',
  version: '1',
  title: 'Contact',
  fields: [{ id: 'f1', name: 'email', type: 'email', props: { label: 'Email' } }],
};

/** A first visit: open the host's form, edit it, and leave without saving. */
function leaveWithAnEdit(title: string, saved = form) {
  vi.useFakeTimers();
  const store = createBuilderStore({ storageKey: KEY });
  const { unmount } = render(<FormBuilder store={store} initialSchema={saved} />);
  act(() => store.getState().updateSchema({ title }));
  act(() => void vi.advanceTimersByTime(1000));
  unmount();
  vi.useRealTimers();
}

describe('a draft over the host’s form', () => {
  it('is offered when it holds edits to that form, and restoring it is reported', () => {
    leaveWithAnEdit('Contact us today');

    const onChange = vi.fn();
    const onDirtyChange = vi.fn();
    const store = createBuilderStore({ storageKey: KEY });
    render(<FormBuilder store={store} storageKey={KEY} initialSchema={form} onChange={onChange} onDirtyChange={onDirtyChange} />);

    // The host's form first, with the draft on offer.
    expect(store.getState().schema.title).toBe('Contact');
    expect(screen.getByText(/changes from .* that were never saved/)).toHaveAttribute('role', 'status');
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Restore changes' }));
    expect(store.getState().schema.title).toBe('Contact us today');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].title).toBe('Contact us today');
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    expect(screen.queryByRole('button', { name: 'Restore changes' })).toBeNull();

    // One undo goes back to the host's form.
    act(() => store.getState().undo());
    expect(store.getState().schema.title).toBe('Contact');
  });

  it('is not offered over a newer version of the form, or once it is saved', async () => {
    leaveWithAnEdit('Old edit');
    // Saved elsewhere since: the host's form moved on from the one edited.
    const newer = { ...form, title: 'Renamed on the server' };
    const first = render(<FormBuilder store={createBuilderStore({ storageKey: KEY })} initialSchema={newer} />);
    expect(screen.queryByRole('button', { name: 'Restore changes' })).toBeNull();
    first.unmount();

    // Edited and saved: the saved form has every edit in the draft.
    const store = createBuilderStore({ storageKey: KEY });
    const saved: FormSchema[] = [];
    render(<FormBuilder store={store} initialSchema={form} onSave={(schema) => void saved.push(schema)} />);
    act(() => store.getState().updateSchema({ title: 'Saved title' }));
    act(() => store.getState().flushDraft());
    fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
    await act(async () => {});
    cleanup();

    render(<FormBuilder store={createBuilderStore({ storageKey: KEY })} initialSchema={saved[0]} />);
    expect(screen.queryByRole('button', { name: 'Restore changes' })).toBeNull();
  });

  it('is removed when the user discards it', () => {
    leaveWithAnEdit('Unwanted');
    const store = createBuilderStore({ storageKey: KEY });
    render(<FormBuilder store={store} initialSchema={form} />);
    fireEvent.click(screen.getByRole('button', { name: 'Discard them' }));
    expect(store.getState().schema.title).toBe('Contact');
    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Restore changes' })).toBeNull();
  });
});

describe('a draft restored with no form from the host', () => {
  it('is reported through onChange', () => {
    window.localStorage.setItem(KEY, JSON.stringify({ ...form, title: 'From the draft' }));
    const onChange = vi.fn();
    render(<FormBuilder storageKey={KEY} onChange={onChange} />);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].title).toBe('From the draft');
  });
});
