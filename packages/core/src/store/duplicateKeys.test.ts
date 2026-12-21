import { describe, it, expect } from 'vitest';
import { createFormStore } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FieldDefinition, FormSchema } from '../types/schema';

/**
 * Two fields with one name (CORE-21) — a copy-pasted field, or two sections
 * built separately. `validateSchema` reports it; at runtime the later field
 * replaced the earlier one, so its rules were all that was checked: a
 * required "email" beside an optional one let an empty form through.
 */

const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });

const storeOf = (fields: FieldDefinition[]) =>
  createFormStore({ id: 'f', version: '1', fields } as FormSchema, { registry });

const email = (id: string, extra: Partial<FieldDefinition> = {}): FieldDefinition => ({ id, name: 'email', type: 'text', ...extra });
const required = { validation: [{ type: 'required' as const, message: 'Email is required' }] };

describe('fields sharing a name', () => {
  it.each([
    ['the required one first', [email('a', required), email('b')]],
    ['the required one last', [email('a'), email('b', required)]],
  ])('check the value against every one of them (%s)', async (_, fields) => {
    const store = storeOf(fields);
    expect(await store.getState().validateForm()).toBe(false);
    expect(store.getState().errors.email).toBe('Email is required');
    store.getState().setValue('email', 'ada@example.com');
    expect(await store.getState().validateForm()).toBe(true);
  });

  it('do not apply the rules of one that is hidden', async () => {
    const store = storeOf([
      { id: 'mode', name: 'mode', type: 'text' },
      email('a', { ...required, conditions: [{ when: { field: 'mode', operator: 'equals', value: 'work' }, then: { action: 'show' } }] }),
      email('b'),
    ]);
    expect(await store.getState().validateForm()).toBe(true);
  });

  it('submit the value while any of them is shown', async () => {
    let submitted: Record<string, unknown> | undefined;
    const store = createFormStore(
      {
        id: 'f',
        version: '1',
        fields: [
          { id: 'mode', name: 'mode', type: 'text' },
          email('a', { conditions: [{ when: { field: 'mode', operator: 'equals', value: 'work' }, then: { action: 'show' } }] }),
          email('b'),
        ],
      } as FormSchema,
      { registry, onSubmit: (values) => void (submitted = values) }
    );
    store.getState().setValue('email', 'ada@example.com');
    await store.getState().submit();
    expect(submitted).toEqual({ mode: '', email: 'ada@example.com' });
  });
});
