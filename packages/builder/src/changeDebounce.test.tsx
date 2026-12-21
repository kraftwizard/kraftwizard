// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore } from './store';

/**
 * `onChange` once for a burst of edits (F-W3): it ran after every change,
 * each keystroke in a label included, so a host saving on it sent a request
 * per keystroke unless it debounced the designer itself.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const form: FormSchema = { id: 'debounced', version: '1', title: 'T', fields: [] };

describe('onChangeDebounce', () => {
  it('reports a burst of changes once, with the form as it ends', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const store = createBuilderStore({ autosave: false });
    render(<FormBuilder store={store} initialSchema={form} onChange={onChange} onChangeDebounce={300} />);
    for (const title of ['A', 'Ab', 'Abc']) {
      act(() => store.getState().updateSchema({ title }));
      act(() => void vi.advanceTimersByTime(100));
    }
    expect(onChange).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(300));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].title).toBe('Abc');
  });

  it('makes a waiting call when the designer unmounts', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const store = createBuilderStore({ autosave: false });
    const { unmount } = render(<FormBuilder store={store} initialSchema={form} onChange={onChange} onChangeDebounce={1000} />);
    act(() => store.getState().updateSchema({ title: 'Last' }));
    unmount();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].title).toBe('Last');
  });

  it('is off by default: each change is reported', () => {
    const onChange = vi.fn();
    const store = createBuilderStore({ autosave: false });
    render(<FormBuilder store={store} initialSchema={form} onChange={onChange} />);
    act(() => store.getState().updateSchema({ title: 'A' }));
    act(() => store.getState().updateSchema({ description: 'B' }));
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
