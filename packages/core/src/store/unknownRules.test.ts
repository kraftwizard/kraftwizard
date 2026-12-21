import { describe, it, expect, vi, afterEach } from 'vitest';
import { createFormStore, registerValidator } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FormSchema, ValidationRule } from '../types/schema';

/**
 * Rules that cannot run (CORE-22). A rule naming an unregistered validator,
 * or of a misspelt type, passed silently: validation failed open, and
 * nothing said so.
 */

const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });

const storeWith = (rule: ValidationRule) =>
  createFormStore({ id: 'f', version: '1', fields: [{ id: 'u', name: 'username', type: 'text', validation: [rule] }] } as FormSchema, {
    registry,
  });

afterEach(() => vi.restoreAllMocks());

describe('a rule naming a validator nobody registered', () => {
  it('fails, and says why once', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = storeWith({ type: 'custom', validator: 'usernameFree', message: 'Taken' });
    store.getState().setValue('username', 'ada');
    expect(await store.getState().validateForm()).toBe(false);
    expect(store.getState().errors.username).toBe('This field could not be checked');
    await store.getState().validateForm();
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0][0])).toContain('usernameFree');
  });

  it('runs once the validator is registered, even after the form was built', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = storeWith({ type: 'custom', validator: 'notAdmin' });
    registerValidator('notAdmin', (value) => (value === 'admin' ? 'Reserved' : undefined));
    store.getState().setValue('username', 'admin');
    expect(await store.getState().validateForm()).toBe(false);
    expect(store.getState().errors.username).toBe('Reserved');
    store.getState().setValue('username', 'ada');
    expect(await store.getState().validateForm()).toBe(true);
  });
});

describe('a rule of an unknown type', () => {
  it('is reported once', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = storeWith({ type: 'requird' as ValidationRule['type'] });
    await store.getState().validateForm();
    await store.getState().validateForm();
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0][0])).toContain('requird');
  });
});
