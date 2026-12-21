import { describe, it, expect } from 'vitest';
import { createFormStore } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import { getIn, hasIn, setIn } from '../utils/valuePath';

/**
 * Field names that are also object properties (SEC-09): `constructor` was
 * seeded with the Object function, `__proto__` replaced the values object's
 * prototype, and reads walked the prototype chain. Schema validation reports
 * such names; the store must still not be corrupted by them.
 */

const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: (() => null) as never, label: 'T', category: 'field', defaultValue: '' });
const NAMES = ['constructor', 'toString', '__proto__', 'hasOwnProperty'];

describe('value paths', () => {
  it('read only own properties', () => {
    expect(getIn({}, ['constructor'])).toBeUndefined();
    expect(hasIn({}, ['toString'])).toBe(false);
  });

  it('write __proto__ as a plain key', () => {
    const next = setIn({}, ['__proto__'], { polluted: true });
    expect(Object.getPrototypeOf(next)).toBe(Object.prototype);
    expect(Object.keys(next)).toEqual(['__proto__']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('a form whose fields have such names', () => {
  it('starts with empty values of its own, and keeps its prototype', () => {
    const store = createFormStore(
      { id: 'f', version: '1', fields: NAMES.map((name) => ({ id: name, name, type: 'text' })) },
      { registry, initialValues: { __proto__: 'x' } as Record<string, unknown> }
    );
    const { values } = store.getState();
    expect(Object.getPrototypeOf(values)).toBe(Object.prototype);
    for (const name of NAMES) expect(Object.prototype.hasOwnProperty.call(values, name)).toBe(true);
    expect(values.constructor).toBe('');
  });

  it('validates and submits them like any other', async () => {
    const store = createFormStore(
      { id: 'f', version: '1', fields: NAMES.map((name) => ({ id: name, name, type: 'text', validation: [{ type: 'required' }] })) },
      { registry }
    );
    for (const name of NAMES) store.getState().setValue(name, 'ok');
    let submitted: Record<string, unknown> | undefined;
    const withSubmit = createFormStore(
      { id: 'f', version: '1', fields: NAMES.map((name) => ({ id: name, name, type: 'text', validation: [{ type: 'required' }] })) },
      { registry, onSubmit: (v) => void (submitted = v) }
    );
    for (const name of NAMES) withSubmit.getState().setValue(name, 'ok');
    await withSubmit.getState().submit();
    expect(submitted && Object.keys(submitted).sort()).toEqual([...NAMES].sort());
    expect(store.getState().isDirty).toBe(true);
  });
});
