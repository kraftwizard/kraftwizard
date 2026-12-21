import { describe, it, expect } from 'vitest';
import { createFormStore } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FormSchema } from '../types/schema';

/**
 * Errors that no longer hold (F-13). A store rebuilt for a changed schema
 * carried every error the old one had found, so a rule taken away still
 * showed; and "fields need attention" counted errors on hidden fields and on
 * keys no field holds, with nothing on screen to attend to.
 */

const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });
registry.register({ type: 'checkbox', component: (() => null) as never, label: 'Tick', category: 'field', defaultValue: false });
registry.register({ type: 'repeater', component: (() => null) as never, label: 'Repeater', category: 'structure', defaultValue: () => [], ownsChildValues: true });

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const form = (required: boolean): FormSchema => ({
  id: 'f',
  version: '1',
  fields: [
    { id: 'name', name: 'name', type: 'text', validation: required ? [{ type: 'required' }] : [] },
    { id: 'city', name: 'city', type: 'text', validation: [{ type: 'required' }] },
    { id: 'email', name: 'email', type: 'text' },
  ],
});

describe('errors after a rebuild (F-13)', () => {
  it('drops an error whose rule is gone, and finds again one that still holds', async () => {
    const first = createFormStore(form(true), { registry });
    first.getState().setTouched('name');
    first.getState().setTouched('city');
    await settle();
    expect(first.getState().errors).toMatchObject({ name: expect.any(String), city: expect.any(String) });

    const second = createFormStore(form(false), { registry, from: first, values: first.getState().values });
    await settle();
    expect(second.getState().errors.name).toBeUndefined();
    expect(second.getState().errors.city).toEqual(expect.any(String));
    expect(second.getState().touched).toMatchObject({ name: true, city: true });
  });

  it('keeps an error set from outside, which still blocks a submit', async () => {
    const first = createFormStore(form(false), { registry });
    first.getState().setError('email', 'Already registered');
    const second = createFormStore(form(false), { registry, from: first, values: first.getState().values });
    await settle();
    expect(second.getState().errors.email).toBe('Already registered');
  });
});

describe('the errors that need attention (F-13)', () => {
  const schema: FormSchema = {
    id: 'f',
    version: '1',
    fields: [
      { id: 'more', name: 'more', type: 'checkbox' },
      {
        id: 'extra',
        name: 'extra',
        type: 'text',
        conditions: [{ when: { field: 'more', operator: 'equals', value: true }, then: { action: 'show' } }],
      },
      { id: 'name', name: 'name', type: 'text' },
      { id: 'lines', name: 'lines', type: 'repeater', children: [{ id: 'sku', name: 'sku', type: 'text' }] },
    ],
  };

  it('are on fields on screen, a repeater item’s included', () => {
    const store = createFormStore(schema, { registry, initialValues: { lines: [{ sku: '' }] } });
    store.getState().setErrors({ name: 'Required', extra: 'Required', ghost: 'Not a field', 'lines.0.sku': 'Required', 'lines.3.sku': 'Gone' });
    // `extra` is hidden, `ghost` is no field, and the fourth line doesn't exist.
    expect(store.getState().visibleErrorCount()).toBe(2);
    store.getState().setValue('more', true);
    store.getState().setErrors({ extra: 'Required' });
    expect(store.getState().visibleErrorCount()).toBe(3);
  });
});

describe('a server’s errors on repeater rows (wave 3)', () => {
  const lines: FormSchema = {
    id: 'f',
    version: '1',
    fields: [{ id: 'lines', name: 'lines', type: 'repeater', children: [{ id: 'sku', name: 'sku', type: 'text' }, { id: 'qty', name: 'qty', type: 'text' }] }],
  };

  it('go only from the row field that was edited', () => {
    const store = createFormStore(lines, { registry, initialValues: { lines: [{ sku: 'A', qty: '1' }, { sku: 'B', qty: '2' }] } });
    store.getState().setErrors({ 'lines.0.sku': 'Unknown SKU', 'lines.0.qty': 'Out of stock', 'lines.1.sku': 'Unknown SKU' });

    // The user corrects the first row's SKU: the whole list is the new value.
    store.getState().setValue('lines', [{ sku: 'A2', qty: '1' }, { sku: 'B', qty: '2' }]);
    expect(store.getState().errors).toMatchObject({ 'lines.0.qty': 'Out of stock', 'lines.1.sku': 'Unknown SKU' });
    expect(store.getState().errors['lines.0.sku']).toBeUndefined();

    store.getState().setValues({ lines: [{ sku: 'A2', qty: '1' }] });
    expect(store.getState().errors['lines.1.sku']).toBeUndefined();
    expect(store.getState().errors['lines.0.qty']).toBe('Out of stock');
  });
});
