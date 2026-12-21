import { describe, it, expect } from 'vitest';
import { createFormStore } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FormSchema } from '../types/schema';

/**
 * What an unfinished response keeps (FORM-31): what a submit would send,
 * never a field marked sensitive or of a sensitive type — inside a repeater's
 * rows and a sensitive container too.
 */

const none = (() => null) as never;
const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: none, label: 'Text', category: 'field', defaultValue: '' });
registry.register({ type: 'password', component: none, label: 'Password', category: 'field', defaultValue: '', sensitive: true });
registry.register({ type: 'panel', component: none, label: 'Panel', category: 'structure', isInput: false, isContainer: true });
registry.register({
  type: 'repeater',
  component: none,
  label: 'Repeater',
  category: 'structure',
  isContainer: true,
  ownsChildValues: true,
  defaultValue: [],
});

const schema: FormSchema = {
  id: 'f',
  version: '1',
  fields: [
    { id: 'n', name: 'name', type: 'text' },
    { id: 'p', name: 'pin', type: 'password' },
    { id: 's', name: 'ssn', type: 'text', sensitive: true },
    { id: 'box', type: 'panel', sensitive: true, children: [{ id: 'b', name: 'bank', type: 'text' }] },
    {
      id: 'r',
      name: 'cards',
      type: 'repeater',
      children: [
        { id: 'l', name: 'label', type: 'text' },
        { id: 'c', name: 'cvc', type: 'text', sensitive: true },
      ],
    },
    {
      id: 'h',
      name: 'hidden',
      type: 'text',
      conditions: [{ when: { field: 'name', operator: 'equals', value: 'show' }, then: { action: 'show' } }],
    },
  ],
};

describe('getPartialValues', () => {
  it('keeps what a submit sends, without sensitive fields at any depth', () => {
    const store = createFormStore(schema, {
      registry,
      initialValues: {
        name: 'Ada',
        pin: '1234',
        ssn: '078-05-1120',
        bank: 'GB00 1234',
        cards: [{ label: 'Work', cvc: '123' }, { label: 'Home', cvc: '456' }],
        hidden: 'kept only when shown',
      },
    });
    expect(store.getState().getPartialValues()).toEqual({ name: 'Ada', cards: [{ label: 'Work' }, { label: 'Home' }] });
  });

  it('follows the form’s submitHiddenFields', () => {
    const store = createFormStore({ ...schema, settings: { submitHiddenFields: true } }, { registry, initialValues: { name: 'Ada', hidden: 'h' } });
    expect(store.getState().getPartialValues()).toMatchObject({ name: 'Ada', hidden: 'h' });
    expect(store.getState().getPartialValues()).not.toHaveProperty('pin');
  });
});
