// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore } from './store';

/**
 * Keys the designer acts on stay in the designer (F-22).
 *
 * Escape that deselected a field, Delete and Cmd/Ctrl+Z went on to the host
 * as well — to a host dialog's own Escape handler, say, which closed the
 * dialog the designer was embedded in. Escape in the designer's own
 * dialogs, Code panel and Preview did the same.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const form: FormSchema = {
  id: 'keys',
  version: '1',
  fields: ['a', 'b', 'c'].map((id) => ({ id, name: id, type: 'text', props: { label: id.toUpperCase() } })),
};

/** The designer inside a host element that, like a host dialog, listens for keys. */
function embed() {
  const host = vi.fn();
  const page = vi.fn();
  const store = createBuilderStore({ autosave: false });
  const onKey = (e: KeyboardEvent) => page(e.key);
  document.addEventListener('keydown', onKey);
  render(
    <div onKeyDown={(e) => host(e.key)}>
      <FormBuilder store={store} initialSchema={form} />
    </div>
  );
  const card = (id: string) => document.querySelector<HTMLElement>(`[data-field-id="${id}"]`)!;
  return { host, page, store, card, done: () => document.removeEventListener('keydown', onKey) };
}

describe('a key the designer acts on', () => {
  it('does not reach the host: Escape, Delete, undo', () => {
    const { host, page, store, card, done } = embed();
    act(() => store.getState().selectField('b'));

    fireEvent.keyDown(card('b'), { key: 'Escape' });
    expect(store.getState().selectedFieldId).toBeNull();

    act(() => store.getState().selectField('b'));
    fireEvent.keyDown(card('a'), { key: 'Delete' });
    expect(store.getState().schema.fields.map((f) => f.id)).toEqual(['b', 'c']);

    fireEvent.keyDown(card('b'), { key: 'z', ctrlKey: true });
    expect(store.getState().schema.fields).toHaveLength(3);

    expect(host).not.toHaveBeenCalled();
    expect(page).not.toHaveBeenCalled();
    done();
  });

  it('closes the designer’s own dialog, Code panel and Preview without reaching the host', async () => {
    const { host, page, done } = embed();

    fireEvent.click(screen.getByRole('button', { name: 'Clear form' }));
    fireEvent.keyDown(screen.getByRole('alertdialog').querySelector('button')!, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'View code' }));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Preview/ }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    expect(host).not.toHaveBeenCalled();
    expect(page).not.toHaveBeenCalled();
    done();
  });
});

describe('a key the designer leaves alone', () => {
  it('still reaches the host: Escape with nothing selected', () => {
    const { host, page, card, done } = embed();
    fireEvent.keyDown(card('a'), { key: 'Escape' });
    expect(host).toHaveBeenCalledWith('Escape');
    expect(page).toHaveBeenCalledWith('Escape');
    done();
  });
});
