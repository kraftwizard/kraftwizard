import { describe, it, expect, vi } from 'vitest';
import { createFormStore } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FieldDefinition, FormSchema } from '../types/schema';

/**
 * Errors set from outside the form's rules — what the server said about the
 * last submit (CORE-33). They never blocked a submit, and the next
 * validation overwrote them, so a rejected form could be sent again
 * unchanged.
 */

const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });

const storeOf = (fields: FieldDefinition[]) => {
  const onSubmit = vi.fn();
  const store = createFormStore({ id: 'f', version: '1', fields } as FormSchema, { registry, onSubmit });
  return { store, onSubmit };
};

describe('an error set from outside', () => {
  it('blocks submit until the user changes that field', async () => {
    const { store, onSubmit } = storeOf([{ id: 'u', name: 'username', type: 'text' }]);
    store.getState().setValue('username', 'ada');
    store.getState().setError('username', 'That name is taken');
    await store.getState().submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(store.getState().errors.username).toBe('That name is taken');

    store.getState().setValue('username', 'ada99');
    expect(store.getState().errors.username).toBeUndefined();
    await store.getState().submit();
    expect(onSubmit).toHaveBeenCalledWith({ username: 'ada99' });
  });

  it('is not overwritten when the field passes its rules', async () => {
    const { store } = storeOf([
      { id: 'e', name: 'email', type: 'text', validation: [{ type: 'required' }] },
    ]);
    store.getState().setValue('email', 'ada@example.com');
    store.getState().setErrors({ email: 'Already registered' });
    expect(await store.getState().validateForm()).toBe(false);
    expect(store.getState().errors.email).toBe('Already registered');
  });

  it('does not block a field that is hidden', async () => {
    const { store, onSubmit } = storeOf([
      { id: 'm', name: 'mode', type: 'text' },
      {
        id: 'v',
        name: 'vat',
        type: 'text',
        conditions: [{ when: { field: 'mode', operator: 'equals', value: 'business' }, then: { action: 'show' } }],
      },
    ]);
    store.getState().setError('vat', 'Invalid VAT number');
    await store.getState().submit();
    expect(onSubmit).toHaveBeenCalled();
  });

  it('is cleared by setError(key, undefined), clearErrors and reset', async () => {
    const { store } = storeOf([{ id: 'u', name: 'username', type: 'text' }]);
    for (const clear of [
      () => store.getState().setError('username', undefined),
      () => store.getState().clearErrors(),
      () => store.getState().reset(),
    ]) {
      store.getState().setError('username', 'Taken');
      clear();
      expect(await store.getState().validateForm()).toBe(true);
    }
  });
});
