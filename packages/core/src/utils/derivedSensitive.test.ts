import { describe, it, expect } from 'vitest';
import { stripSensitiveValues } from './sensitiveValues';
import { createFormStore } from '../store/formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FieldDefinition, FormSchema } from '../types/schema';

/**
 * A value derived from a sensitive field is sensitive too (F-19). A computed
 * field over a card number, a field a password was copied into, a `setValue`
 * rule that tests the PIN: each carried the value, or what it tells, past
 * `stripSensitiveValues` and into `onPartial`.
 */

const card: FieldDefinition = { id: 'card', name: 'cardNumber', type: 'text', sensitive: true };
const form = (...fields: FieldDefinition[]): FormSchema => ({ id: 'f', version: '1', fields: [card, ...fields] });
const kept = (schema: FormSchema, values: Record<string, unknown>) => Object.keys(stripSensitiveValues(schema, values)).sort();

describe('values derived from a sensitive field (F-19)', () => {
  it('strips a computed field that reads one, by name, id, $() or values[], and a chain of them', () => {
    const schema = form(
      { id: 'last4', name: 'last4', type: 'text', computed: { expression: 'right(cardNumber, 4)' } },
      { id: 'byId', name: 'byId', type: 'text', computed: { expression: 'card' } },
      { id: 'dollar', name: 'dollar', type: 'text', computed: { expression: '$("cardNumber")' } },
      { id: 'lookup', name: 'lookup', type: 'text', computed: { expression: "values['cardNumber']" } },
      { id: 'masked', name: 'masked', type: 'text', computed: { expression: '"**** " + last4' } },
      { id: 'total', name: 'total', type: 'number', computed: { expression: 'price * qty' } },
      { id: 'price', name: 'price', type: 'number' },
      { id: 'qty', name: 'qty', type: 'number' }
    );
    const values = { cardNumber: '4111111111111111', last4: '1111', byId: 'x', dollar: 'x', lookup: 'x', masked: '**** 1111', total: 6, price: 2, qty: 3 };
    expect(kept(schema, values)).toEqual(['price', 'qty', 'total']);
  });

  it('strips one that reads a field by a name it works out, or a function without dependencies', () => {
    const schema = form(
      { id: 'pick', name: 'pick', type: 'text', computed: { expression: '$(which)' } },
      { id: 'index', name: 'index', type: 'text', computed: { expression: 'values[which]' } },
      { id: 'fn', name: 'fn', type: 'text', computed: { expression: () => 'x' } },
      { id: 'fnSafe', name: 'fnSafe', type: 'text', computed: { expression: () => 'x', dependencies: ['which'] } },
      { id: 'fnCard', name: 'fnCard', type: 'text', computed: { expression: () => 'x', dependencies: ['cardNumber'] } },
      { id: 'which', name: 'which', type: 'text' }
    );
    expect(kept(schema, { cardNumber: '1', pick: '1', index: '1', fn: 'x', fnSafe: 'x', fnCard: 'x', which: 'cardNumber' })).toEqual(['fnSafe', 'which']);
  });

  it('strips what a sensitive field copies into, and what a setValue rule testing one sets', () => {
    const schema = form(
      { id: 'pw', name: 'password', type: 'password', actions: { onChange: [{ type: 'copyToField', params: { targetField: 'backup' } }] } },
      { id: 'backup', name: 'backup', type: 'text' },
      {
        id: 'hint',
        name: 'hint',
        type: 'text',
        conditions: [{ when: { field: 'other', operator: 'isEmpty', or: [{ field: 'password', operator: 'equals', value: 'hunter2' }] }, then: { action: 'setValue', value: 'weak' } }],
      },
      {
        id: 'other',
        name: 'other',
        type: 'text',
        conditions: [{ when: { field: 'cardNumber', operator: 'isNotEmpty' }, then: { action: 'setValue', target: 'flag', value: true } }],
      },
      { id: 'flag', name: 'flag', type: 'checkbox' },
      { id: 'name', name: 'name', type: 'text', actions: { onChange: [{ type: 'copyToField', params: { targetField: 'display' } }] } },
      { id: 'display', name: 'display', type: 'text' }
    );
    const values = { cardNumber: '1', password: 'hunter2', backup: 'hunter2', hint: 'weak', other: '', flag: true, name: 'Ada', display: 'Ada' };
    expect(kept(schema, values)).toEqual(['display', 'name', 'other']);
  });

  it('keeps a form with no sensitive field as it was, a string naming a field included', () => {
    const schema: FormSchema = { id: 'f', version: '1', fields: [{ id: 'a', name: 'a', type: 'text', computed: { expression: '$(b)' } }, { id: 'b', name: 'b', type: 'text' }] };
    expect(kept(schema, { a: 1, b: 2 })).toEqual(['a', 'b']);
  });

  it('leaves them out of what an unfinished response keeps in the browser too', () => {
    const registry = new FieldTypeRegistry();
    registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });
    const store = createFormStore(form({ id: 'copy', name: 'copy', type: 'text', computed: { expression: () => 'derived', dependencies: ['cardNumber'] } }, { id: 'note', name: 'note', type: 'text' }), {
      registry,
      initialValues: { cardNumber: '4111', note: 'hi' },
    });
    expect(store.getState().getPartialValues()).toEqual({ note: 'hi' });
  });
});
