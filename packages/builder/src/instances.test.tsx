// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, act, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore, clearBuilderDraft } from './store';

/**
 * One designer's state is its own (BLD-04).
 *
 * The store was made once, at import: every designer on a page shared one
 * form and one undo history, and its draft was read before any page code
 * ran, under one key for every form, tenant and user — on a shared machine
 * the next user opened the last one's unsaved form, and the server rendered
 * an empty designer where the browser rendered the draft.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
});

const draft = (label: string): FormSchema => ({
  id: 'drafted',
  version: '1',
  fields: [{ id: 'd', name: 'drafted', type: 'text', props: { label } }],
});

const canvases = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.kwf-builder-canvas')];

describe('two designers on a page', () => {
  it('each keep their own form', () => {
    const { container } = render(
      <>
        <FormBuilder autosave={false} />
        <FormBuilder autosave={false} />
      </>
    );
    const [first] = [...container.querySelectorAll<HTMLElement>('.kwf-builder')];
    fireEvent.click(within(first).getAllByRole('button', { name: /^Text/ })[0]);

    const [canvasA, canvasB] = canvases(container);
    expect(canvasA.querySelectorAll('[data-field-id]').length).toBe(1);
    expect(canvasB.querySelectorAll('[data-field-id]').length).toBe(0);
  });
});

describe('the autosaved draft', () => {
  it('is kept under the key it is given, and opened only from it', () => {
    vi.useFakeTimers();
    const store = createBuilderStore({ storageKey: 'drafts:alice:f1' });
    render(<FormBuilder store={store} />);
    act(() => store.getState().updateSchema({ title: 'Alice’s form' }));
    act(() => void vi.advanceTimersByTime(1000));
    expect(window.localStorage.getItem('drafts:alice:f1')).toContain('Alice’s form');
    expect(window.localStorage.getItem('kraftwizard.forms.builder.draft')).toBeNull();
    cleanup();

    // Another user's designer does not open it.
    const bob = createBuilderStore({ storageKey: 'drafts:bob:f1' });
    render(<FormBuilder store={bob} />);
    expect(bob.getState().schema.title).not.toBe('Alice’s form');
  });

  it('is neither saved nor opened with autosave off', () => {
    vi.useFakeTimers();
    window.localStorage.setItem('kraftwizard.forms.builder.draft', JSON.stringify(draft('From the draft')));
    const store = createBuilderStore({ autosave: false });
    render(<FormBuilder store={store} />);
    expect(screen.queryByText('From the draft')).toBeNull();

    act(() => store.getState().updateSchema({ title: 'Edited' }));
    act(() => void vi.advanceTimersByTime(1000));
    expect(window.localStorage.getItem('kraftwizard.forms.builder.draft')).toContain('From the draft');
  });

  it('can be removed, on sign-out say', () => {
    window.localStorage.setItem('drafts:alice:f1', JSON.stringify(draft('x')));
    clearBuilderDraft('drafts:alice:f1');
    expect(window.localStorage.getItem('drafts:alice:f1')).toBeNull();
  });

  it('is opened once the designer mounts, so the server and the browser render the same', async () => {
    window.localStorage.setItem('kraftwizard.forms.builder.draft', JSON.stringify(draft('From the draft')));
    // A fresh module graph: before, the draft was read on import.
    vi.resetModules();
    const { FormBuilder: Fresh } = await import('./FormBuilder');

    expect(renderToString(<Fresh />)).not.toContain('From the draft');
    render(<Fresh />);
    expect(screen.getAllByText('From the draft').length).toBeGreaterThan(0);
  });
});

describe('the drag-and-drop context', () => {
  it('names its live regions the same on every render, as hydration needs', () => {
    // The draggables point at dnd-kit's instructions by id; its own counter
    // made that id differ from one render (the server's) to the next (the
    // browser's): DndDescribedBy-0, then DndDescribedBy-1.
    const ids = (html: string) => [...new Set([...html.matchAll(/aria-describedby="([^"]+)"/g)].map((m) => m[1]))];
    const first = ids(renderToString(<FormBuilder autosave={false} />));
    const second = ids(renderToString(<FormBuilder autosave={false} />));
    expect(first.length).toBeGreaterThan(0);
    expect(second).toEqual(first);
  });
});

/**
 * Two designers on a page don't collide (F-24): the inspector's, the JSON
 * dialog's, the Code panel's and the theme editor's ids were fixed strings
 * (`kwf-prop-name`, `kwf-json-text`), so the second designer's labels named
 * the first one's inputs; and two designers on the default draft key
 * overwrote each other's drafts without a word.
 */
describe('two designers on a page, again', () => {
  // Two forms: their fields' ids differ, as generated ids do. (The canvas
  // names a field's control after the field's id, in core's renderer, so
  // one form open in both designers still shares those.)
  const formWith = (id: string): FormSchema => ({
    id: `form-${id}`,
    version: '1',
    fields: [{ id, name: 'tag', type: 'text', props: { label: 'Tag' } }],
  });
  const duplicateIds = () => {
    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  };

  it('give every element an id of its own', async () => {
    const stores = [createBuilderStore({ autosave: false }), createBuilderStore({ autosave: false })];
    const { container } = render(
      <>
        {stores.map((store, i) => (
          <FormBuilder key={i} store={store} initialSchema={formWith(`t${i}`)} />
        ))}
      </>
    );
    act(() => stores.forEach((store, i) => store.getState().selectField(`t${i}`)));
    expect(duplicateIds()).toEqual([]);

    // The JSON and Code panels of both, and both theme editors.
    for (const name of ['Import JSON', 'View code']) {
      for (const designer of container.querySelectorAll<HTMLElement>('.kwf-builder')) {
        fireEvent.click(within(designer).getByRole('button', { name }));
      }
      await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(2));
      expect(duplicateIds()).toEqual([]);
      for (const dialog of screen.getAllByRole('dialog')) fireEvent.keyDown(dialog, { key: 'Escape' });
    }
    for (const designer of container.querySelectorAll<HTMLElement>('.kwf-builder')) {
      fireEvent.click(within(designer).getByRole('button', { name: 'Settings' }));
    }
    await waitFor(() => expect(document.querySelectorAll('.kwf-builder-palette')).toHaveLength(2));
    expect(duplicateIds()).toEqual([]);
  });

  it('say so when both autosave under one key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(
      <>
        <FormBuilder />
        <FormBuilder storageKey="drafts:b" />
      </>
    );
    expect(warn).not.toHaveBeenCalled();
    cleanup();

    render(
      <>
        <FormBuilder />
        <FormBuilder />
      </>
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('"kraftwizard.forms.builder.draft"');
    warn.mockRestore();
  });
});
