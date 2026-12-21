// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from '../FormBuilder';
import { createBuilderStore } from '../store';

/**
 * The form as JSON, edited in the designer (F-W3): the problems
 * `validateSchema` finds show as the user types, and Apply puts the form on
 * the canvas as one step to undo, refused while the JSON is invalid.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const form: FormSchema = {
  id: 'json',
  version: '1',
  title: 'Before',
  fields: [{ id: 'a', name: 'email', type: 'email', props: { label: 'Email' } }],
};

async function openEditor() {
  const store = createBuilderStore({ autosave: false });
  render(<FormBuilder store={store} initialSchema={form} />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }));
  const text = (await screen.findByRole('textbox', { name: 'The form as JSON' })) as HTMLTextAreaElement;
  const apply = screen.getByRole('button', { name: 'Apply' });
  const status = () => text.getAttribute('aria-describedby') && document.getElementById(text.getAttribute('aria-describedby')!)!.textContent;
  return { store, text, apply, status };
}

describe('the JSON editor', () => {
  it('opens on the form as it is, with no problems', async () => {
    const { text, apply, status } = await openEditor();
    expect(JSON.parse(text.value)).toMatchObject({ id: 'json', title: 'Before' });
    expect(status()).toBe('No problems.');
    expect(apply).toBeEnabled();
  });

  it('says where the JSON breaks, and refuses to apply it', async () => {
    const { text, apply, status, store } = await openEditor();
    fireEvent.change(text, { target: { value: '{\n  "id": "json",\n  "fields": [,]\n}' } });
    expect(status()).toMatch(/Not valid JSON at line 3, column \d+\./);
    expect(text).toHaveAttribute('aria-invalid', 'true');
    expect(apply).toBeDisabled();
    fireEvent.click(apply);
    expect(store.getState().schema.title).toBe('Before');
  });

  it('lists the schema’s errors as you type, and refuses them too', async () => {
    const { text, apply, status } = await openEditor();
    const twice = { ...form, fields: [form.fields[0], { ...form.fields[0] }] };
    fireEvent.change(text, { target: { value: JSON.stringify(twice) } });
    expect(status()).toMatch(/Error fields\[1\]\.id The id "a" is also used at fields\[0\]/);
    expect(apply).toBeDisabled();
  });

  it('checks the form’s formulas: an error stops it, a name it can’t find only warns (AI-P0)', async () => {
    const { text, apply, status } = await openEditor();
    const withFormula = (expression: string) =>
      JSON.stringify({ ...form, fields: [...form.fields, { id: 't', name: 'total', type: 'number', computed: { expression } }] });

    fireEvent.change(text, { target: { value: withFormula('email ^ 2') } });
    expect(status()).toMatch(/Error fields\[1\]\.computed\.expression \^ is bitwise XOR here/);
    expect(apply).toBeDisabled();

    fireEvent.change(text, { target: { value: withFormula('price * 2') } });
    expect(status()).toMatch(/Warning fields\[1\]\.computed\.expression No field has the id or name "price"/);
    expect(apply).toBeEnabled();
  });

  it('applies a sound form as one step the user can undo, warnings and all', async () => {
    const { text, apply, status, store } = await openEditor();
    const next = { ...form, title: 'After', fields: [...form.fields, { id: 'b', name: 'mystery', type: 'notAType' }] };
    fireEvent.change(text, { target: { value: JSON.stringify(next, null, 2) } });
    expect(status()).toMatch(/1 problem:.*Warning/);
    fireEvent.click(apply);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(store.getState().schema.title).toBe('After');
    expect(store.getState().schema.fields).toHaveLength(2);
    act(() => store.getState().undo());
    expect(store.getState().schema.title).toBe('Before');
  });
});
