import { describe, it, expect, vi } from 'vitest';
import { createFormStore } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FormSchema } from '../types/schema';

/**
 * What the form's values mean (CORE-38): a field typed in and put back was
 * dirty for good, and keys of an edited record that no field holds — its
 * `id` — were dropped, so the submit could not say which record it was.
 */

const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });

const schema: FormSchema = { id: 'f', version: '1', fields: [{ id: 'n', name: 'name', type: 'text' }] };

describe('dirty', () => {
  it('clears when a field is put back as it started', () => {
    const store = createFormStore(schema, { registry, initialValues: { name: 'Ada' } });
    store.getState().setValue('name', 'Grace');
    expect(store.getState().isDirty).toBe(true);
    store.getState().setValue('name', 'Ada');
    expect(store.getState().isDirty).toBe(false);
    expect(store.getState().dirty.name).toBe(false);
  });

  it('is measured from the values a reset loads', () => {
    const store = createFormStore(schema, { registry });
    store.getState().reset({ name: 'Ada' });
    store.getState().setValues({ name: 'Ada' });
    expect(store.getState().isDirty).toBe(false);
  });
});

describe('keys no field holds', () => {
  it('are kept from the initial values and submitted', async () => {
    const onSubmit = vi.fn();
    const store = createFormStore(schema, { registry, onSubmit, initialValues: { id: 42, name: 'Ada' } });
    await store.getState().submit();
    expect(onSubmit).toHaveBeenCalledWith({ id: 42, name: 'Ada' });
    store.getState().reset();
    expect(store.getState().values).toEqual({ id: 42, name: 'Ada' });
  });
});
