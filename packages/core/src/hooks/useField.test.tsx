// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { KraftFormProvider, useKraftFormContext } from '../context';
import { useField } from './useField';
import type { FormSchema } from '../types/schema';

/**
 * `useField`, the hook custom field authors build on (CORE-12).
 *
 * It found a field by `id` and then read `values[id]` — but values are kept
 * under `name ?? id`, and the README tells authors to name every field. So for
 * any named field the value stayed `undefined` forever (probe H1), and
 * `useField('email')` threw "not found" (probe H2). It also set the HTML
 * `name` to the id, turned a cleared number into 0, bound checkboxes through
 * `value` instead of `checked`, and kept one option of a multi-select.
 */

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const schema: FormSchema = {
  id: 'hook',
  version: '1',
  fields: [
    { id: 'field-1', name: 'email', type: 'text', props: { label: 'Email', required: true } },
    { id: 'field-2', name: 'age', type: 'number' },
    { id: 'field-3', name: 'agree', type: 'checkbox' },
    { id: 'field-4', name: 'toppings', type: 'multiselect' },
    { id: 'field-5', type: 'text' },
  ],
};

let values: Record<string, unknown> = {};
function Values() {
  const { store } = useKraftFormContext();
  values = store.getState().values;
  store.subscribe((state) => (values = state.values));
  return null;
}

function Text({ fieldRef }: { fieldRef: string }) {
  const { inputProps, value } = useField<string>(fieldRef);
  return (
    <>
      <input aria-label="input" {...inputProps} />
      <output data-testid="value">{String(value)}</output>
    </>
  );
}

function renderWith(children: React.ReactNode, initialValues?: Record<string, unknown>) {
  return render(
    <KraftFormProvider schema={schema} initialValues={initialValues}>
      {children}
      <Values />
    </KraftFormProvider>
  );
}

describe('a named field (probes H1/H2)', () => {
  it.each([
    ['its id', 'field-1'],
    ['its name', 'email'],
  ])('is found by %s, and reads and writes the value kept under its name', async (_how, ref) => {
    renderWith(<Text fieldRef={ref} />, { email: 'ada@example.com' });
    expect(screen.getByLabelText('input')).toHaveValue('ada@example.com');

    fireEvent.change(screen.getByLabelText('input'), { target: { value: 'grace@example.com' } });
    await waitFor(() => expect(screen.getByTestId('value').textContent).toBe('grace@example.com'));
    expect(values.email).toBe('grace@example.com');
  });

  it('names the input by the key the value is submitted under', () => {
    renderWith(<Text fieldRef="field-1" />);
    expect(screen.getByLabelText('input')).toHaveAttribute('name', 'email');
  });

  it('gives the input its form’s DOM id, so two forms on a page share none (wave 3)', () => {
    // The bare field id was the same in both, and a label could name the
    // other form's input.
    render(
      <>
        <KraftFormProvider schema={schema} idPrefix="a-">
          <Text fieldRef="email" />
        </KraftFormProvider>
        <KraftFormProvider schema={schema} idPrefix="b-">
          <Text fieldRef="email" />
        </KraftFormProvider>
      </>
    );
    const [first, second] = screen.getAllByLabelText('input');
    expect(first).toHaveAttribute('id', 'a-field-1');
    expect(second).toHaveAttribute('id', 'b-field-1');
  });

  it('describes the input by its error under that id', async () => {
    renderWith(<Text fieldRef="email" />);
    fireEvent.blur(screen.getByLabelText('input'));
    await waitFor(() => expect(screen.getByLabelText('input')).toHaveAttribute('aria-describedby', `${screen.getByLabelText('input').id}-error`));
    expect(screen.getByLabelText('input').id).not.toBe('field-1');
  });

  it('still works for a field with no name', () => {
    renderWith(<Text fieldRef="field-5" />);
    fireEvent.change(screen.getByLabelText('input'), { target: { value: 'x' } });
    expect(values['field-5']).toBe('x');
  });
});

describe('reading the control', () => {
  it('stores a cleared or half-typed number as null, not 0', () => {
    function Age() {
      const { inputProps } = useField<number | null>('age');
      return <input aria-label="age" type="number" {...inputProps} />;
    }
    renderWith(<Age />, { age: 30 });
    fireEvent.change(screen.getByLabelText('age'), { target: { value: '' } });
    expect(values.age).toBeNull();
    fireEvent.change(screen.getByLabelText('age'), { target: { value: '42' } });
    expect(values.age).toBe(42);
  });

  it('binds a checkbox through checked', () => {
    function Agree() {
      const { inputProps } = useField<boolean>('agree');
      return <input aria-label="agree" type="checkbox" {...inputProps} />;
    }
    renderWith(<Agree />, { agree: true });
    expect(screen.getByLabelText('agree')).toBeChecked();
    fireEvent.click(screen.getByLabelText('agree'));
    expect(values.agree).toBe(false);
  });

  it('keeps every option chosen in a multiple select', () => {
    function Toppings() {
      const { inputProps } = useField<string[]>('toppings');
      return (
        <select aria-label="toppings" multiple {...(inputProps as unknown as React.SelectHTMLAttributes<HTMLSelectElement>)}>
          <option value="cheese">Cheese</option>
          <option value="olives">Olives</option>
          <option value="basil">Basil</option>
        </select>
      );
    }
    renderWith(<Toppings />, { toppings: [] });
    const select = screen.getByLabelText('toppings') as HTMLSelectElement;
    select.options[0].selected = true;
    select.options[2].selected = true;
    fireEvent.change(select);
    expect(values.toppings).toEqual(['cheese', 'basil']);
  });
});
