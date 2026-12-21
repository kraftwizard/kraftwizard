// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { registerAllComponents } from '@kraftwizard/forms-components';
import useBuilderStore from './store';
import { FormBuilder } from './FormBuilder';

/**
 * Saving says what happened (BLD-26): "Saved" was shown the moment `onSave`
 * was called, even when it failed; without `onSave` the button claimed a
 * draft it had not written yet; and leaving the page within the autosave's
 * debounce lost the last change.
 */

beforeAll(() => registerAllComponents());
beforeEach(() => {
  window.localStorage.clear();
  useBuilderStore.getState().loadSchema({ id: 's', version: '1', fields: [] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Save', () => {
  it('reports a failed save as failed', async () => {
    render(<FormBuilder store={useBuilderStore} onSave={() => Promise.reject(new Error('500'))} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
    });
    expect(screen.getByText('Could not save. Try again.')).toBeInTheDocument();
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('says Saving… until the host’s save finishes', async () => {
    // "Saved" shows for two seconds. On a loaded machine two real seconds
    // could pass before the check below, so the clock is the test's.
    vi.useFakeTimers();
    let finish!: () => void;
    render(<FormBuilder store={useBuilderStore} onSave={() => new Promise<void>((resolve) => (finish = resolve))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
    expect(screen.getByText('Saving…')).toBeInTheDocument();
    await act(async () => finish());
    expect(screen.getByText('Saved')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(2000));
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('writes the draft at once when there is no onSave', () => {
    vi.useFakeTimers();
    render(<FormBuilder store={useBuilderStore} />);
    act(() => useBuilderStore.getState().updateSchema({ title: 'Just typed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(window.localStorage.getItem('kraftwizard.forms.builder.draft')).toContain('Just typed');
  });
});

describe('leaving the page', () => {
  it('writes an autosave still waiting', () => {
    vi.useFakeTimers();
    render(<FormBuilder store={useBuilderStore} />);
    act(() => useBuilderStore.getState().updateSchema({ title: 'Last change' }));
    window.dispatchEvent(new Event('pagehide'));
    expect(window.localStorage.getItem('kraftwizard.forms.builder.draft')).toContain('Last change');
  });
});
