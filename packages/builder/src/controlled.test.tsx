// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore, internals } from './store';

/**
 * The designer controlled by its host (F-08). With only `initialSchema`, a
 * host's update to the same form (another tab's edit, a server merge) was
 * dropped, and another form wiped the user's undo history. `value` shows
 * each update as one undoable step, and passing back what `onChange`
 * reported changes nothing.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const form = (id: string, ...names: string[]): FormSchema => ({
  id,
  version: '1.0.0',
  title: id,
  fields: names.map((name) => ({ id: name, name, type: 'text', props: { label: name } })),
});
const names = (schema: FormSchema) => schema.fields.map((field) => field.name);

function host(initial: FormSchema) {
  const store = createBuilderStore({ autosave: false });
  const onChange = vi.fn();
  const view = render(<FormBuilder store={store} value={initial} onChange={onChange} />);
  const pass = (value: FormSchema) => view.rerender(<FormBuilder store={store} value={value} onChange={onChange} />);
  return { store, onChange, pass };
}

describe('a controlled designer (F-08)', () => {
  it('shows a change the host makes to the same form, as one step the user can undo', () => {
    const { store, onChange, pass } = host(form('signup', 'email'));
    expect(names(store.getState().schema)).toEqual(['email']);
    expect(store.getState().canUndo).toBe(false);

    pass(form('signup', 'email', 'company'));
    expect(names(store.getState().schema)).toEqual(['email', 'company']);
    // Not the user's edit: not reported back.
    expect(onChange).not.toHaveBeenCalled();

    act(() => store.getState().undo());
    expect(names(store.getState().schema)).toEqual(['email']);
  });

  it('keeps the undo history when the host opens another form', () => {
    const { store, pass } = host(form('signup', 'email'));
    act(() => store.getState().updateSchema({ title: 'Edited' }));
    pass(form('survey', 'rating'));
    expect(store.getState().schema.id).toBe('survey');
    act(() => store.getState().undo());
    expect(store.getState().schema).toMatchObject({ id: 'signup', title: 'Edited' });
  });

  it('takes back what onChange reported without a step of its own', () => {
    const { store, onChange, pass } = host(form('signup', 'email'));
    act(() => store.getState().updateSchema({ title: 'Edited' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    const historyLength = internals(store).getState().history.length;

    // The host stores it and passes it back, as a controlled component's host does.
    pass(onChange.mock.calls[0][0] as FormSchema);
    // An equal form, made afresh, changes nothing either.
    pass(JSON.parse(JSON.stringify(onChange.mock.calls[0][0])) as FormSchema);
    expect(internals(store).getState().history).toHaveLength(historyLength);
    expect(onChange).toHaveBeenCalledTimes(1);
    act(() => store.getState().undo());
    expect(store.getState().schema.title).toBe('signup');
  });

  it('keeps the selection where the field is still there', () => {
    const { store, pass } = host(form('signup', 'email', 'company'));
    act(() => store.getState().selectField('company'));
    pass(form('signup', 'email', 'company', 'phone'));
    expect(store.getState().selectedFieldId).toBe('company');
    pass(form('signup', 'email'));
    expect(store.getState().selectedFieldId).toBeNull();
  });
});
