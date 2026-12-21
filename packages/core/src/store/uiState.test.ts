import { describe, it, expect, vi } from 'vitest';
import { createFormStore } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FormSchema } from '../types/schema';

/**
 * A wizard's step and the open tab are UI state (LAY-19): moving between
 * steps marked the form dirty and called `onChange` with `{ signup: 2 }`,
 * and the step could not be restored from `initialValues`.
 */

const registry = new FieldTypeRegistry();
const stub = (() => null) as never;
registry.register({ type: 'text', component: stub, label: 'Text', category: 'field', defaultValue: '' });
registry.register({ type: 'wizard', component: stub, label: 'Wizard', category: 'structure', isInput: false, isContainer: true });

const schema: FormSchema = {
  id: 'f',
  version: '1',
  fields: [{ id: 'w', name: 'signup', type: 'wizard', children: [{ id: 'e', name: 'email', type: 'text' }] }],
};

describe('a wizard step', () => {
  it('neither dirties the form nor reaches onChange', () => {
    const onChange = vi.fn();
    const store = createFormStore(schema, { registry, onChange });
    store.getState().setValue('signup', 1);
    expect(store.getState().values.signup).toBe(1);
    expect(store.getState().isDirty).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('starts where the initial values say, and is not submitted', async () => {
    const onSubmit = vi.fn();
    const store = createFormStore(schema, { registry, onSubmit, initialValues: { signup: 1, email: 'a@b.co' } });
    expect(store.getState().values.signup).toBe(1);
    await store.getState().submit();
    expect(onSubmit).toHaveBeenCalledWith({ email: 'a@b.co' });
  });
});

describe('UI state set with other values', () => {
  it('does not dirty the form', () => {
    const store = createFormStore(schema, { registry });
    store.getState().setValues({ signup: 1 });
    expect(store.getState().isDirty).toBe(false);
  });
});
