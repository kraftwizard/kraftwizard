import { describe, it, expect } from 'vitest';
import { createFormStore } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import { validateSchema } from '../utils/validateSchema';
import type { FormSchema, ValidationRule } from '../types/schema';

/**
 * Built-in rules that read one way and checked another (CORE-24): `pattern`
 * matched anywhere in the value, length rules ignored lists, and `required`
 * refused a Yes/No answer of `false`.
 */

const registry = new FieldTypeRegistry();
const stub = (() => null) as never;
registry.register({ type: 'text', component: stub, label: 'Text', category: 'field', defaultValue: '' });
registry.register({ type: 'checkbox', component: stub, label: 'Checkbox', category: 'field', defaultValue: false });
registry.register({ type: 'radio', component: stub, label: 'Radio', category: 'field', defaultValue: '' });
registry.register({ type: 'checkboxGroup', component: stub, label: 'Group', category: 'field', defaultValue: () => [] });

/** The error `rule` gives `value` on a field of `type`. */
async function errorFor(type: string, rule: ValidationRule, value: unknown) {
  const schema = { id: 'f', version: '1', fields: [{ id: 'x', name: 'x', type, validation: [rule] }] } as FormSchema;
  const store = createFormStore(schema, { registry });
  store.getState().setValue('x', value);
  await store.getState().validateField('x');
  return store.getState().errors.x;
}

describe('pattern', () => {
  it('must match the whole value, as HTML pattern does', async () => {
    const zip = { type: 'pattern', value: '[0-9]{5}', message: 'Five digits' } as const;
    expect(await errorFor('text', zip, 'abc12345xyz')).toBe('Five digits');
    expect(await errorFor('text', zip, '12345')).toBeUndefined();
    expect(await errorFor('text', { type: 'pattern', value: 'cat|dog' }, 'cats')).toBeDefined();
    expect(await errorFor('text', { type: 'pattern', value: '^\\d+$' }, '42')).toBeUndefined();
  });

  it('takes flags', async () => {
    const code = { type: 'pattern', value: '[a-z]+', flags: 'i' } as const;
    expect(await errorFor('text', code, 'ABC')).toBeUndefined();
    expect(await errorFor('text', { type: 'pattern', value: '[a-z]+' }, 'ABC')).toBeDefined();
  });

  it('flags other than i, m, s, u are reported', () => {
    const { issues } = validateSchema(
      { id: 'f', version: '1', fields: [{ id: 'x', name: 'x', type: 'text', validation: [{ type: 'pattern', value: 'a', flags: 'g' }] }] },
      { registry }
    );
    expect(issues.map((issue) => issue.path)).toContain('fields[0].validation[0].flags');
  });
});

describe('minLength and maxLength on a list', () => {
  it('count the items chosen', async () => {
    expect(await errorFor('checkboxGroup', { type: 'minLength', value: 2 }, ['ham'])).toBe('Choose at least 2');
    expect(await errorFor('checkboxGroup', { type: 'minLength', value: 2 }, ['ham', 'egg'])).toBeUndefined();
    expect(await errorFor('checkboxGroup', { type: 'maxLength', value: 2 }, ['a', 'b', 'c'])).toBe('Choose no more than 2');
  });

  it('leave an empty list to `required`', async () => {
    expect(await errorFor('checkboxGroup', { type: 'minLength', value: 2 }, [])).toBeUndefined();
  });
});

describe('required', () => {
  it('accepts false as an answer to a choice', async () => {
    expect(await errorFor('radio', { type: 'required' }, false)).toBeUndefined();
  });

  it('still wants a tick box ticked', async () => {
    expect(await errorFor('checkbox', { type: 'required' }, false)).toBe('This field is required');
    expect(await errorFor('checkbox', { type: 'required' }, true)).toBeUndefined();
  });
});

describe('required, on an answer of only spaces', () => {
  it.each(['   ', '\t', ' \n '])('refuses %j, as it refuses nothing at all', async (value) => {
    expect(await errorFor('text', { type: 'required' }, value)).toBeTruthy();
  });

  it('refuses a list of them, and takes text with spaces around it', async () => {
    expect(await errorFor('checkboxGroup', { type: 'required' }, ['  '])).toBeTruthy();
    expect(await errorFor('text', { type: 'required' }, '  Ada  ')).toBeUndefined();
  });

  it('refuses them on a server too', async () => {
    const { validateValues } = await import('./validateValues');
    const schema = { id: 'f', version: '1', fields: [{ id: 'x', name: 'x', type: 'text', props: { required: true } }] } as FormSchema;
    expect((await validateValues(schema, { x: '   ' }, { registry })).errors.x).toBeTruthy();
  });
});
