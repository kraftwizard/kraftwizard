// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import type { FieldDefinition, FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from '../FormBuilder';
import { createBuilderStore } from '../store';

/**
 * A field's calculation in the inspector (AI-P0): `computed`, `blankWhen`,
 * `displayOnly` and `sensitive` were in the schema with no control in the
 * designer, so a calculated field could only be written by hand.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const fields: FieldDefinition[] = [
  { id: 'p', name: 'price', type: 'number', props: { label: 'Price' } },
  { id: 'q', name: 'quantity', type: 'number', props: { label: 'Quantity' } },
];

async function open(field: FieldDefinition) {
  const schema: FormSchema = { id: 'calc', version: '1', fields: [...fields, field] };
  const store = createBuilderStore({ autosave: false });
  render(<FormBuilder store={store} initialSchema={schema} />);
  act(() => store.getState().selectField(field.id));
  await screen.findByText('Calculation');
  const current = () => store.getState().schema.fields[2];
  return { store, current };
}

const total: FieldDefinition = { id: 't', name: 'total', type: 'number', props: { label: 'Total' } };

describe('a field’s calculation', () => {
  it('turns on, takes a formula with its problems shown as typed, and turns off leaving no key', async () => {
    const { current } = await open(total);
    expect(screen.queryByLabelText('Formula')).toBeNull();
    fireEvent.click(screen.getByLabelText("Calculate this field's value"));

    const formula = screen.getByLabelText('Formula');
    fireEvent.change(formula, { target: { value: 'price ^ 2' } });
    expect(current().computed).toEqual({ expression: 'price ^ 2' });
    expect(formula).toHaveAttribute('aria-invalid', 'true');
    expect(formula).toHaveAccessibleDescription(/\^ is bitwise XOR here/);

    fireEvent.change(formula, { target: { value: 'price * quantity' } });
    expect(formula).not.toHaveAttribute('aria-invalid');
    expect(formula).not.toHaveAccessibleDescription();

    fireEvent.click(screen.getByLabelText("Calculate this field's value"));
    expect('computed' in current()).toBe(false);
  });

  it('writes blankWhen as a list, keeps what it has no control for, and removes it when emptied', async () => {
    const { current } = await open({ ...total, computed: { expression: 'price', onError: 'null' } });
    const box = screen.getByLabelText('Blank until these are filled');
    fireEvent.change(box, { target: { value: 'price, readings.value' } });
    expect(current().computed).toEqual({ expression: 'price', onError: 'null', blankWhen: ['price', 'readings.value'] });
    fireEvent.change(box, { target: { value: '' } });
    expect(current().computed).toEqual({ expression: 'price', onError: 'null' });
  });

  it('sets displayOnly once, with the calculation', async () => {
    const { current } = await open({ ...total, computed: { expression: 'price' } });
    const toggles = screen.getAllByRole('checkbox', { name: 'Show as a result, not an input' });
    expect(toggles).toHaveLength(1);
    fireEvent.click(toggles[0]);
    expect(current().props?.displayOnly).toBe(true);
    fireEvent.click(toggles[0]);
    expect(current().props?.displayOnly).toBeUndefined();
  });
});

describe('sensitive', () => {
  it('is a toggle that leaves no key when off', async () => {
    const { current } = await open(total);
    const toggle = screen.getByRole('checkbox', { name: 'Sensitive' });
    fireEvent.click(toggle);
    expect(current().sensitive).toBe(true);
    fireEvent.click(toggle);
    expect('sensitive' in current()).toBe(false);
  });

  it('is on, and fixed, for a type that always is', async () => {
    await open({ id: 'x', name: 'secret', type: 'password', props: { label: 'Secret' } });
    expect(screen.getByRole('checkbox', { name: 'Sensitive' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Sensitive' })).toBeDisabled();
  });
});
