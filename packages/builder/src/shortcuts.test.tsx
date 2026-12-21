// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import useBuilderStore from './store';
import { FormBuilder } from './FormBuilder';

/**
 * The designer's keyboard shortcuts stay inside the designer (BLD-05).
 *
 * They listened on the whole document, and Cmd/Ctrl+Z called
 * `preventDefault()` before the text-editing check: undo in the host page's
 * own text fields undid the designer instead. Delete and Backspace skipped
 * only text inputs, so Backspace on any focused button — the host's, or
 * Cancel in the designer's own clear-form dialog — deleted the selected
 * field.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const schema: FormSchema = {
  id: 'shortcuts',
  version: '1',
  settings: {},
  fields: [
    { id: 'f-name', name: 'name', type: 'text', props: { label: 'Name' } },
    { id: 'f-email', name: 'email', type: 'email', props: { label: 'Email' } },
  ],
};

beforeEach(() => {
  useBuilderStore.getState().loadSchema(schema);
  useBuilderStore.getState().selectField('f-name');
});

const fieldIds = () => useBuilderStore.getState().schema.fields.map((f) => f.id);

function Host() {
  return (
    <>
      <input aria-label="Host notes" />
      <button type="button">Host action</button>
      <FormBuilder store={useBuilderStore} />
    </>
  );
}

describe('shortcuts pressed outside the designer', () => {
  it('leave undo in the host page’s own text fields to the field', () => {
    render(<Host />);
    useBuilderStore.getState().updateFieldProps('f-email', { label: 'Work email' });
    const notes = screen.getByRole('textbox', { name: 'Host notes' });
    notes.focus();

    const undo = fireEvent.keyDown(notes, { key: 'z', ctrlKey: true });
    expect(undo).toBe(true); // not prevented
    expect(useBuilderStore.getState().schema.fields[1].props?.label).toBe('Work email');
  });

  it('do not delete the selected field on Backspace from a host button', () => {
    render(<Host />);
    const host = screen.getByRole('button', { name: 'Host action' });
    host.focus();
    fireEvent.keyDown(host, { key: 'Backspace' });
    fireEvent.keyDown(host, { key: 'Delete' });
    expect(fieldIds()).toEqual(['f-name', 'f-email']);
  });

  it('do not paste into the form from the host page', () => {
    render(<Host />);
    useBuilderStore.getState().copyField('f-name');
    const host = screen.getByRole('button', { name: 'Host action' });
    fireEvent.keyDown(host, { key: 'v', ctrlKey: true });
    expect(fieldIds()).toEqual(['f-name', 'f-email']);
  });
});

describe('shortcuts pressed inside the designer', () => {
  it('ignore Backspace on a button in the designer’s own dialog', () => {
    render(<FormBuilder store={useBuilderStore} />);
    // A toolbar button when there is room, an item under More actions when not.
    const clear = screen.queryByRole('button', { name: 'Clear form' });
    if (clear) fireEvent.click(clear);
    else {
      fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Clear form' }));
    }
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    cancel.focus();
    fireEvent.keyDown(cancel, { key: 'Backspace' });
    expect(fieldIds()).toEqual(['f-name', 'f-email']);
  });

  it('ignore Delete on a toolbar button', () => {
    render(<FormBuilder store={useBuilderStore} />);
    const undoButton = screen.getByRole('button', { name: 'Undo' });
    fireEvent.keyDown(undoButton, { key: 'Delete' });
    expect(fieldIds()).toEqual(['f-name', 'f-email']);
  });

  it('leave undo in the properties panel’s text inputs to the input', () => {
    render(<FormBuilder store={useBuilderStore} />);
    useBuilderStore.getState().updateFieldProps('f-name', { label: 'Full name' });
    const input = screen.getByRole('textbox', { name: 'Label' });
    const undo = fireEvent.keyDown(input, { key: 'z', metaKey: true });
    expect(undo).toBe(true);
    expect(useBuilderStore.getState().schema.fields[0].props?.label).toBe('Full name');
  });

  it('still undo, and delete the selected field, from the canvas', () => {
    const { container } = render(<FormBuilder store={useBuilderStore} />);
    const canvas = container.querySelector<HTMLElement>('.kwf-canvas-form')!;
    useBuilderStore.getState().updateFieldProps('f-name', { label: 'Full name' });
    canvas.focus();
    fireEvent.keyDown(canvas, { key: 'z', ctrlKey: true });
    expect(useBuilderStore.getState().schema.fields[0].props?.label).toBe('Name');

    fireEvent.keyDown(canvas, { key: 'Delete' });
    expect(fieldIds()).toEqual(['f-email']);
  });
});
