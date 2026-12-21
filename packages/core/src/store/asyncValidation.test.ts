import { describe, it, expect, vi, afterEach } from 'vitest';
import { createFormStore, registerValidator } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FormSchema } from '../types/schema';

/**
 * Async validators (CORE-23). Results were written in the order they
 * arrived, so a slow check of an earlier value overwrote the answer for the
 * current one; and a validator that threw left `isValidating` true for good.
 */

const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });

const storeWith = (validator: string) =>
  createFormStore(
    { id: 'f', version: '1', fields: [{ id: 'u', name: 'username', type: 'text', validation: [{ type: 'custom', validator }] }] } as FormSchema,
    { registry }
  );

const after = <T,>(ms: number, value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

afterEach(() => vi.restoreAllMocks());

describe('async validation', () => {
  it('keeps the result for the latest value, whichever finishes last', async () => {
    // "ada" is taken, and the server is slow to say so; "adx" is free, fast.
    registerValidator('usernameFree', (value) => (value === 'ada' ? after(40, 'Taken') : after(1, undefined)));
    const store = storeWith('usernameFree');
    store.getState().setValue('username', 'ada');
    const first = store.getState().validateField('username');
    store.getState().setValue('username', 'adx');
    const second = store.getState().validateField('username');
    await Promise.all([first, second]);
    expect(store.getState().errors.username).toBeUndefined();
  });

  it('turns a validator that throws into an error on its field', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    registerValidator('lookupDown', () => Promise.reject(new Error('network')));
    const store = storeWith('lookupDown');
    store.getState().setValue('username', 'ada');
    await expect(store.getState().validateForm()).resolves.toBe(false);
    expect(store.getState().errors.username).toBe('This field could not be checked');
    expect(store.getState().isValidating).toBe(false);
  });
});
