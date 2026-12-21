// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore, useBuilderStore } from './store';
import type { PropertyEditorProps } from './hostUi';

/**
 * The host's own editors and panels in the designer (F-W3): the inspector
 * drew every setting with its own controls, and neither it nor the toolbar
 * had a place for a host's panels.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const form: FormSchema = {
  id: 'host',
  version: '1',
  fields: [
    { id: 't', name: 'title', type: 'text', props: { label: 'Title' } },
    { id: 'r', name: 'score', type: 'rating', props: { label: 'Score' } },
  ],
};

/** A host's editor: a select of three sizes, standing in for a colour picker or an asset chooser. */
function Choice({ id, value, onChange }: PropertyEditorProps) {
  return (
    <select id={id} value={String(value ?? '')} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value) || e.target.value)}>
      <option value="">—</option>
      <option value="3">3</option>
      <option value="5">5</option>
      <option value="Type here">Type here</option>
    </select>
  );
}

function open(props: Partial<Parameters<typeof FormBuilder>[0]>, select: string) {
  const store = createBuilderStore({ autosave: false });
  render(<FormBuilder store={store} initialSchema={form} {...props} />);
  act(() => store.getState().selectField(select));
  return store;
}

describe('propertyEditors', () => {
  it('replaces the inspector’s control for a setting, by key, and edits it as one undoable step', () => {
    const store = open({ propertyEditors: { placeholder: Choice } }, 't');
    const editor = screen.getByLabelText('Placeholder');
    expect(editor.tagName).toBe('SELECT');
    fireEvent.change(editor, { target: { value: 'Type here' } });
    expect(store.getState().schema.fields[0].props?.placeholder).toBe('Type here');
    act(() => store.getState().undo());
    expect(store.getState().schema.fields[0].props?.placeholder).toBeUndefined();
  });

  it('by type and key, wins over one by key, and adds a setting the type does not declare', () => {
    const store = open({ propertyEditors: { max: () => null, 'rating.max': Choice, 'rating.brand': Choice } }, 'r');
    fireEvent.change(screen.getByLabelText('Number of stars'), { target: { value: '5' } });
    expect(store.getState().schema.fields[1].props?.max).toBe(5);
    const more = screen.getByText('More settings').parentElement!;
    fireEvent.change(within(more).getByLabelText('brand'), { target: { value: '3' } });
    expect(store.getState().schema.fields[1].props?.brand).toBe(3);
  });
});

describe('slots', () => {
  it('put the host’s panels in the toolbar and at the foot of the inspector', () => {
    open(
      {
        slots: {
          toolbar: <button type="button">Publish to Acme</button>,
          inspector: (field) => <p>{field ? `Acme notes for ${field.name}` : 'Acme notes for the form'}</p>,
        },
      },
      't'
    );
    expect(screen.getByRole('button', { name: 'Publish to Acme' }).closest('.kwf-builder-toolbar')).not.toBeNull();
    expect(screen.getByText('Acme notes for title').closest('.kwf-builder-properties')).not.toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Style' }));
    expect(screen.getByText('Acme notes for title')).toBeInTheDocument();
  });

  it('give the inspector’s slot the form when no field is selected', () => {
    const store = open({ slots: { inspector: (field) => <p>{field ? 'a field' : 'the form'}</p> } }, 't');
    act(() => store.getState().selectField(null));
    expect(screen.getByText('the form')).toBeInTheDocument();
  });

  describe('panel', () => {
    const other: FormSchema = { id: 'host', version: '1', fields: [{ id: 'n', name: 'note', type: 'text', props: { label: 'Note' } }] };

    /** A host's panel with something to apply: a suggestion, an import, a merge from elsewhere. */
    function Offer() {
      const replaceSchema = useBuilderStore((state) => state.replaceSchema);
      return <button type="button" onClick={() => replaceSchema(other)}>Use this form</button>;
    }

    const labels = (store: ReturnType<typeof open>) => store.getState().schema.fields.map((field) => field.props?.label);

    it('sits beside the canvas, after the inspector', () => {
      const { container } = render(<FormBuilder initialSchema={form} autosave={false} slots={{ panel: <p>Acme panel</p> }} />);
      const panel = screen.getByText('Acme panel').parentElement!;
      expect(panel).toHaveClass('kwf-builder-host-panel');
      expect(panel.parentElement).toBe(container.querySelector('.kwf-builder-main'));
      expect(container.querySelector('.kwf-builder-properties')!.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('takes up no room until the host has something to show', () => {
      const { container } = render(<FormBuilder initialSchema={form} autosave={false} slots={{ panel: null }} />);
      expect(container.querySelector('.kwf-builder-host-panel')).toBeNull();
    });

    it('can apply a whole form as one change, which one undo takes back', () => {
      const changes: FormSchema[] = [];
      const store = open({ onChange: (schema) => changes.push(schema), slots: { panel: <Offer /> } }, 't');
      fireEvent.click(screen.getByRole('button', { name: 'Use this form' }));
      expect(labels(store)).toEqual(['Note']);
      expect(changes).toHaveLength(1);
      expect(changes[0].fields.map((field) => field.name)).toEqual(['note']);
      expect(store.getState().selectedFieldId).toBeNull();
      act(() => store.getState().undo());
      expect(labels(store)).toEqual(['Title', 'Score']);
      expect(store.getState().canUndo).toBe(false);
      act(() => store.getState().redo());
      expect(labels(store)).toEqual(['Note']);
    });

    it('keeps the user’s edits below it in the history', () => {
      const store = open({ slots: { panel: <Offer /> } }, 't');
      act(() => store.getState().updateField('t', { props: { label: 'Headline' } }));
      fireEvent.click(screen.getByRole('button', { name: 'Use this form' }));
      act(() => store.getState().undo());
      expect(labels(store)).toEqual(['Headline', 'Score']);
    });
  });
});
