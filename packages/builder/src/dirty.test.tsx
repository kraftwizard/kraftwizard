// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore } from './store';

/**
 * Unsaved changes (F-09). The designer had no dirty state, and "Saved"
 * covered an edit made while the save was running, so a host prompting
 * before leaving had nothing to ask and a user trusted a save that missed
 * their last change. Now only the revision handed to `onSave` is marked
 * saved, `isDirty` and `onDirtyChange` say what is unsaved, and Cmd/Ctrl+S
 * saves from anywhere in the designer.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const form: FormSchema = { id: 'signup', version: '1.0.0', title: 'Signup', fields: [{ id: 'email', name: 'email', type: 'email', props: { label: 'Email' } }] };
const status = () => document.querySelector('.kwf-toolbar-status')?.textContent ?? '';

function designer(onSave: (schema: FormSchema) => void | Promise<unknown>) {
  const store = createBuilderStore({ autosave: false });
  const onDirtyChange = vi.fn();
  const view = render(<FormBuilder store={store} initialSchema={form} onSave={onSave} onDirtyChange={onDirtyChange} />);
  const root = view.container.querySelector<HTMLElement>('.kwf-builder')!;
  return { store, onDirtyChange, root };
}

describe('unsaved changes (F-09)', () => {
  it('opens a form clean, and is dirty after the user’s first change', () => {
    const { store, onDirtyChange } = designer(() => undefined);
    expect(store.getState().isDirty).toBe(false);
    act(() => store.getState().updateSchema({ title: 'Edited' }));
    expect(store.getState().isDirty).toBe(true);
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  });

  it('marks saved only what it saved: an edit during the save stays unsaved', async () => {
    let finish!: () => void;
    const { store, onDirtyChange } = designer(() => new Promise<void>((resolve) => (finish = resolve)));
    act(() => store.getState().updateSchema({ title: 'First' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
    expect(status()).toBe('Saving…');

    // Typed while the save runs.
    act(() => store.getState().updateSchema({ title: 'Second' }));
    await act(async () => finish());
    expect(store.getState().isDirty).toBe(true);
    expect(status()).not.toBe('Saved');
    expect(status()).toMatch(/not saved/);
    expect(onDirtyChange).not.toHaveBeenCalledWith(false);

    // Saved again with nothing new: clean.
    fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
    await act(async () => finish());
    expect(store.getState().isDirty).toBe(false);
    expect(status()).toBe('Saved');
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
  });

  it('saves on Cmd/Ctrl+S inside the designer, while typing in the inspector too, and not from the host page', async () => {
    const onSave = vi.fn();
    const { store, root } = designer(onSave);
    act(() => store.getState().updateSchema({ title: 'Edited' }));

    fireEvent.keyDown(document.body, { key: 's', ctrlKey: true });
    expect(onSave).not.toHaveBeenCalled();

    const keyEvent = fireEvent.keyDown(root, { key: 's', ctrlKey: true });
    // The browser's own Save page is not run.
    expect(keyEvent).toBe(false);
    await act(async () => undefined);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(store.getState().isDirty).toBe(false);

    act(() => store.getState().updateSchema({ title: 'Again' }));
    const input = root.querySelector<HTMLInputElement>('.kwf-builder-properties input[type="text"]')!;
    fireEvent.keyDown(input, { key: 's', metaKey: true });
    await act(async () => undefined);
    expect(onSave).toHaveBeenCalledTimes(2);
  });
});
