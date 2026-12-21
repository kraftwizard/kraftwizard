// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { componentRegistry, registerFieldType, type FieldDefinition, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import useBuilderStore, { createBuilderStore } from './store';
import { FormBuilder } from './FormBuilder';

/**
 * One bad schema must not take the designer down, or keep it down (BLD-09).
 *
 * The only check on an import or a draft was `Array.isArray(fields)`. A field
 * whose props had the wrong shape — `matrix.rows: "x"` — threw while the
 * inspector rendered it and unmounted the whole designer; and autosave had
 * already written the schema, so every reload crashed again until
 * localStorage was cleared by hand.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  // An autosave a test left pending (it is debounced) must not land in the
  // next test's storage: under load it overwrote the draft planted below.
  useBuilderStore.getState().cancelDraftSave();
  window.localStorage.clear();
});

const malformed: FieldDefinition[] = [
  { id: 'm', name: 'grid', type: 'matrix', props: { label: 'Grid', rows: 'x', columns: 'y' } as never },
  { id: 's', name: 'size', type: 'select', props: { label: 'Size', options: 'abc' } as never },
  { id: 'ok', name: 'email', type: 'email', props: { label: 'Email' } },
];

describe('a field the inspector cannot show', () => {
  it.each(['m', 's'])('leaves the designer up when %s is selected, with a way out', (id) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useBuilderStore.getState().loadSchema({ id: 'bad', version: '1', fields: malformed });
    useBuilderStore.getState().selectField(id);
    const { container } = render(<FormBuilder store={useBuilderStore} />);

    expect(container.querySelector('.kwf-builder-canvas')).not.toBeNull();
    expect(screen.getByText(/properties could not be shown/i)).toBeInTheDocument();

    // Selecting a sound field shows its properties again.
    fireEvent.click(container.querySelector('[data-field-id="ok"]')!);
    expect(screen.getByRole('textbox', { name: 'Label' })).toHaveValue('Email');
  });

  it('offers to delete the field', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useBuilderStore.getState().loadSchema({ id: 'bad', version: '1', fields: malformed });
    useBuilderStore.getState().selectField('m');
    render(<FormBuilder store={useBuilderStore} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete this field' }));
    expect(useBuilderStore.getState().schema.fields.map((f) => f.id)).toEqual(['s', 'ok']);
  });
});

describe('importing', () => {
  const importing = (value: unknown) => () =>
    useBuilderStore.getState().importSchema(typeof value === 'string' ? value : JSON.stringify(value));

  it('refuses a schema with structural errors, saying what they are', () => {
    useBuilderStore.getState().loadSchema({ id: 'kept', version: '1', fields: [] });
    const twoIds: FormSchema = {
      id: 'x',
      version: '1',
      fields: [
        { id: 'a', name: 'one', type: 'text' },
        { id: 'a', name: 'two', type: 'text' },
      ],
    };
    expect(importing(twoIds)).toThrow(/id "a" is also used/);
    expect(importing({ id: 'x', version: '1', fields: [{ name: 'no-id-or-type' }] })).toThrow(/needs a string `id` and `type`/);
    expect(useBuilderStore.getState().schema.id).toBe('kept');
  });

  it('refuses a file far larger than any form', () => {
    const huge = JSON.stringify({ id: 'x', version: '1', fields: [], padding: 'x'.repeat(6 * 1024 * 1024) });
    expect(importing(huge)).toThrow(/too large/i);
  });
});

describe('the autosaved draft', () => {
  it('is set aside, not loaded, when it is not a sound schema', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    window.localStorage.setItem(
      'kraftwizard.forms.builder.draft',
      JSON.stringify({ id: 'draft', version: '1', fields: [{ id: 'a', type: 'text' }, { id: 'a', type: 'text' }] })
    );
    // The draft is read when a designer mounts (BLD-04).
    const store = createBuilderStore();
    render(<FormBuilder store={store} />);
    expect(store.getState().schema.id).not.toBe('draft');
    // Kept under another key rather than destroyed.
    expect(window.localStorage.getItem('kraftwizard.forms.builder.draft.rejected')).toContain('"draft"');
  });
});

describe('a change that takes the designer down', () => {
  it('is not autosaved, and the designer offers a way back', () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      useBuilderStore.getState().loadSchema({ id: 'fine', version: '1', fields: [] });
      window.localStorage.clear();
      // A change, waiting to be autosaved, then a failure the parts of the
      // designer do not contain themselves.
      useBuilderStore.getState().updateSchema({ title: 'Broken by this change' });
      registerFieldType({
        type: 'labelThrows',
        component: () => null,
        category: 'field',
        get label(): string {
          throw new Error('descriptor is broken');
        },
      });
      render(<FormBuilder store={useBuilderStore} />);

      expect(screen.getByText(/designer could not show this form/i)).toBeInTheDocument();
      vi.advanceTimersByTime(2000);
      expect(window.localStorage.getItem('kraftwizard.forms.builder.draft')).toBeNull();

      componentRegistry.unregister('labelThrows');
      fireEvent.click(screen.getByRole('button', { name: 'Undo last change' }));
      expect(useBuilderStore.getState().schema.title).not.toBe('Broken by this change');
      expect(screen.queryByText(/designer could not show this form/i)).toBeNull();
    } finally {
      componentRegistry.unregister('labelThrows');
      vi.useRealTimers();
    }
  });
});

describe('discarding the draft (BLD-24)', () => {
  it('cancels the save still pending, which wrote the form back', () => {
    vi.useFakeTimers();
    try {
      useBuilderStore.getState().loadSchema({ id: 'f', version: '1', fields: [] });
      window.localStorage.clear();
      useBuilderStore.getState().updateSchema({ title: 'About to be discarded' });
      useBuilderStore.getState().resetDraft();
      vi.advanceTimersByTime(2000);
      expect(window.localStorage.getItem('kraftwizard.forms.builder.draft')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
