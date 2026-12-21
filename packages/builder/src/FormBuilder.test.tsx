// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import useBuilderStore from './store';
import { FormBuilder } from './FormBuilder';
import { TemplateGallery } from './components/TemplateGallery';

/**
 * Opening a form in the designer (BLD-02).
 *
 * The designer applied `initialSchema` by shallow-merging it into a store that
 * outlives any one builder, after its `onChange` effect had already fired with
 * whatever the store held. A host wired as `onChange={s => api.save(formId, s)}`
 * saved form A over form B every time B was opened; B inherited A's
 * description and theme; and one undo brought A back, ready to be saved.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const formA: FormSchema = {
  id: 'A',
  version: '1',
  title: 'Form A',
  description: 'About A',
  settings: { theme: 'dark', locale: 'fr' },
  fields: [{ id: 'a1', name: 'company', type: 'text', props: { label: 'Company' } }],
};

const formB: FormSchema = {
  id: 'B',
  version: '1',
  title: 'Form B',
  settings: {},
  fields: [{ id: 'b1', name: 'email', type: 'email', props: { label: 'Email' } }],
};

/** Open form A in a builder and close it again, as a host's previous page did. */
function openAndCloseA() {
  const { unmount } = render(<FormBuilder store={useBuilderStore} initialSchema={formA} />);
  unmount();
}

describe('opening a form (probes B1/B2)', () => {
  it('reports nothing for the form it opens — least of all the previous one', () => {
    openAndCloseA();
    const onChange = vi.fn();
    render(<FormBuilder store={useBuilderStore} initialSchema={formB} onChange={onChange} />);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('opens exactly the form it is given, carrying nothing over from the last one', () => {
    openAndCloseA();
    render(<FormBuilder store={useBuilderStore} initialSchema={formB} />);

    const { schema, selectedFieldId } = useBuilderStore.getState();
    expect(schema.id).toBe('B');
    expect(schema.description).toBeUndefined();
    expect(schema.settings).toEqual({});
    expect(selectedFieldId).toBeNull();
  });

  it('starts a fresh undo history, so undo cannot bring back the other form', () => {
    openAndCloseA();
    render(<FormBuilder store={useBuilderStore} initialSchema={formB} />);

    expect(useBuilderStore.getState().canUndo).toBe(false);
    act(() => useBuilderStore.getState().undo());
    expect(useBuilderStore.getState().schema.id).toBe('B');
  });

  it('opens another form when the host passes a different one', () => {
    const onChange = vi.fn();
    const { rerender } = render(<FormBuilder store={useBuilderStore} initialSchema={formA} onChange={onChange} />);
    rerender(<FormBuilder store={useBuilderStore} initialSchema={formB} onChange={onChange} />);

    expect(useBuilderStore.getState().schema).toMatchObject({ id: 'B', settings: {} });
    expect(useBuilderStore.getState().canUndo).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('brings an old saved form up to date as it opens it (BLD-10)', () => {
    render(
      <FormBuilder store={useBuilderStore}
        initialSchema={{
          id: 'C',
          version: '1',
          settings: {},
          fields: [{ id: 'c1', name: 'consent', type: 'checkbox', defaultValue: 'false', props: { label: 'I agree' } }],
        }}
      />
    );
    // The string "false" is truthy: it rendered the consent box ticked. It
    // means "no default", so the checkbox starts unticked.
    expect(useBuilderStore.getState().schema.fields[0]).not.toHaveProperty('defaultValue');
  });
});

describe('reporting the designer’s edits', () => {
  it('reports each edit once, with the edited form', () => {
    const onChange = vi.fn();
    render(<FormBuilder store={useBuilderStore} initialSchema={formB} onChange={onChange} />);

    act(() => useBuilderStore.getState().updateFieldProps('b1', { label: 'Work email' }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toMatchObject({ id: 'B', fields: [{ props: { label: 'Work email' } }] });
  });

  it('reports an undo, which changes the form too', () => {
    const onChange = vi.fn();
    render(<FormBuilder store={useBuilderStore} initialSchema={formB} onChange={onChange} />);
    act(() => useBuilderStore.getState().updateFieldProps('b1', { label: 'Work email' }));
    act(() => useBuilderStore.getState().undo());

    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange.mock.calls[1][0]).toMatchObject({ fields: [{ props: { label: 'Email' } }] });
  });

  it('keeps the edits, and reports nothing, when the host re-renders with the same form', () => {
    const onChange = vi.fn();
    const { rerender } = render(<FormBuilder store={useBuilderStore} initialSchema={formB} onChange={onChange} />);
    act(() => useBuilderStore.getState().updateFieldProps('b1', { label: 'Work email' }));

    // A fresh object and a fresh inline handler, as a host's re-render passes.
    rerender(<FormBuilder store={useBuilderStore} initialSchema={{ ...formB }} onChange={(s) => onChange(s)} />);

    expect(useBuilderStore.getState().schema.fields[0].props?.label).toBe('Work email');
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('loading a template', () => {
  it('replaces the form rather than merging into it, and can be undone', () => {
    act(() => useBuilderStore.getState().loadSchema(formA));
    render(<TemplateGallery />);

    fireEvent.click(screen.getByRole('button', { name: /Contact form/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Load template' }));

    const loaded = useBuilderStore.getState().schema;
    expect(loaded.fields.some((field) => field.name === 'firstName')).toBe(true);
    // Form A's description and theme do not leak into the template.
    expect(loaded.description).not.toBe('About A');
    expect(loaded.settings?.theme).not.toBe('dark');

    act(() => useBuilderStore.getState().undo());
    expect(useBuilderStore.getState().schema).toMatchObject({ id: 'A', description: 'About A' });
  });
});

describe('typing a currency code in the designer (FLD-01)', () => {
  it('keeps the designer up while the code is incomplete', () => {
    const amount = {
      id: 'amount-1',
      name: 'amount',
      type: 'numberFormat',
      props: { label: 'Amount', format: 'currency', currency: 'USD' },
    };
    render(<FormBuilder store={useBuilderStore} initialSchema={{ id: 'D', version: '1', settings: {}, fields: [amount] }} />);
    act(() => useBuilderStore.getState().selectField(amount.id));

    // The editor commits every keystroke; "I" and "IN" are not currencies.
    // Cleared, the code stays empty rather than falling back to the type's
    // default (BLD-11).
    const code = screen.getByLabelText('Currency code');
    for (const typed of ['', 'I', 'IN', 'INR']) {
      fireEvent.change(code, { target: { value: typed } });
      expect(useBuilderStore.getState().schema.fields[0].props?.currency).toBe(typed);
      expect(document.querySelector('.kwf-builder')).not.toBeNull();
    }
  });
});
