import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildRefToKeyMap,
  computedValue,
  evaluateFieldConditions,
  resolveFieldState,
  setExpressionEvaluator,
  stripSensitiveValues,
  tableHeaderRows,
  tableTotal,
  testPattern,
  walkFields,
  type FieldDefinition,
  type FormSchema,
} from './server';
import { validateValues } from './server/validate';

/**
 * The form's logic from the server entry, with no React: what a server needs
 * to re-check a submission as the browser did. It could check and upgrade a
 * schema there, but not tell that a rule hid a required field.
 */

afterEach(() => setExpressionEvaluator(null));

const schema: FormSchema = {
  id: 'signup',
  version: '1',
  fields: [
    { id: 'f1', name: 'plan', type: 'select', props: { label: 'Plan' } },
    {
      id: 'f2',
      name: 'teamSize',
      type: 'number',
      props: { label: 'Team size', required: true },
      // By id: conditions may name a field by either.
      conditions: [{ when: { field: 'f1', operator: 'equals', value: 'team' }, then: { action: 'show' } }],
    },
    { id: 'f3', name: 'seats', type: 'number', props: { label: 'Seats' } },
    { id: 'f4', name: 'price', type: 'number', props: { label: 'Price' }, computed: { expression: 'seats * 10' } },
  ],
};

const refs = buildRefToKeyMap(schema);
const resolve = (ref: string) => refs.get(ref) ?? ref;
const field = (name: string) => {
  let found: FieldDefinition | undefined;
  walkFields(schema.fields, (f) => {
    if (f.name === name) found = f;
  });
  return found!;
};

describe('@kraftwizard/forms-core/server', () => {
  it('says whether a rule leaves a required field asked for', () => {
    const solo = resolveFieldState(field('teamSize'), { plan: 'solo' }, resolve);
    expect(solo.visible).toBe(false);
    const team = resolveFieldState(field('teamSize'), { plan: 'team' }, resolve);
    expect(team).toMatchObject({ visible: true, props: { required: true } });
    expect(evaluateFieldConditions(field('teamSize').conditions, { plan: 'team' }, resolve).visible).toBe(true);
  });

  it('computes a value with the installed evaluator', () => {
    setExpressionEvaluator((expression, { values }) => (expression === 'seats * 10' ? Number(values.seats) * 10 : undefined));
    expect(computedValue(field('price'), { seats: 4 }, resolve)).toBe(40);
    // A failure gives the form's fallback, not the last value.
    const failing = { ...field('price'), computed: { expression: 'boom', defaultValue: 0 } };
    setExpressionEvaluator(() => {
      throw new Error('unknown name');
    });
    expect(computedValue(failing, { seats: 4 }, resolve)).toBe(0);
    expect(computedValue(field('plan'), {}, resolve)).toBeUndefined();
  });

  it('tests an author pattern, and refuses one that could hang', () => {
    expect(testPattern('^POL-\\d{6}$', 'POL-123456')).toBe(true);
    expect(testPattern('^POL-\\d{6}$', 'POL-12')).toBe(false);
    expect(testPattern('^(a+)+$', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaa!')).toBeUndefined();
  });

  it('strips sensitive answers at any depth, as the renderer does for unfinished responses', () => {
    const form: FormSchema = {
      id: 'apply',
      version: '1',
      fields: [
        { id: 'n', name: 'name', type: 'text' },
        { id: 'pw', name: 'password', type: 'password' },
        { id: 'sig', name: 'signed', type: 'signature' },
        { id: 'ssn', name: 'ssn', type: 'text', sensitive: true },
        { id: 'box', type: 'panel', sensitive: true, children: [{ id: 'iban', name: 'iban', type: 'text' }] },
        {
          id: 'cards',
          name: 'cards',
          type: 'repeater',
          children: [
            { id: 'label', name: 'label', type: 'text' },
            { id: 'cvc', name: 'cvc', type: 'text', sensitive: true },
          ],
        },
        {
          id: 'billing',
          name: 'billing',
          type: 'embeddedForm',
          props: { formSchema: { id: 'b', version: '1', fields: [{ id: 'st', name: 'street', type: 'text' }, { id: 'tax', name: 'taxId', type: 'text', sensitive: true }] } },
        },
        { id: 'secretForm', name: 'secretForm', type: 'embeddedForm', sensitive: true },
        { id: 'pin', name: 'pin', type: 'pinPad' },
      ],
    };
    const values = {
      name: 'Ada',
      password: 'hunter2',
      signed: 'data:image/png;base64,AAAA',
      ssn: '078-05-1120',
      iban: 'GB00',
      cards: [{ label: 'Work', cvc: '123' }, { label: 'Home', cvc: '456' }],
      billing: { street: '1 Main St', taxId: 'T-1', recordId: 7 },
      secretForm: { anything: 1 },
      pin: '0000',
      extra: 'kept',
    };
    const before = JSON.stringify(values);
    expect(stripSensitiveValues(form, values)).toEqual({
      name: 'Ada',
      cards: [{ label: 'Work' }, { label: 'Home' }],
      billing: { street: '1 Main St', recordId: 7 },
      pin: '0000',
      extra: 'kept',
    });
    expect(JSON.stringify(values)).toBe(before);
    // A custom type the server is told about.
    expect(stripSensitiveValues(form, values, { types: { get: (type) => (type === 'pinPad' ? { sensitive: true } : undefined) } })).not.toHaveProperty('pin');
    // A section loaded at run time, by its key.
    const loaded: FormSchema = { id: 'l', version: '1', fields: [{ id: 'e', name: 'embed', type: 'embeddedForm' }] };
    expect(
      stripSensitiveValues(loaded, { embed: { a: 1, b: 2 } }, { sections: (key) => (key === 'embed' ? [{ id: 'b', name: 'b', type: 'password' }] : undefined) })
    ).toEqual({ embed: { a: 1 } });
  });

  it('gives a table’s footer and headers as the form shows them', () => {
    const rows = [{ note: 'x' }, { note: '' }, { note: 'y' }];
    expect(tableTotal(rows, { id: 'note', header: 'Note', type: 'text', total: 'count' })).toBe(2);
    expect(tableHeaderRows([{ header: 'Trial', span: 2 }], 2).paths).toEqual([['Trial'], ['Trial']]);
  });

  it('is built without React, zustand or "use client"', () => {
    const built = readFileSync(join(__dirname, '..', 'dist', 'server.js'), 'utf8');
    expect(built).not.toMatch(/^["']use client["']/);
    expect(built).not.toMatch(/from\s*["'](react|react-dom|zustand)(\/[^"']*)?["']/);
    expect(built).toContain('evaluateFieldConditions');
  });

  it('leaves the form store to its own entry, also without React, zustand or "use client"', () => {
    // The store is most of `validateValues`; a server that only checks
    // schemas does not carry it.
    expect(readFileSync(join(__dirname, '..', 'dist', 'server.js'), 'utf8')).not.toContain('validateValues');
    const validate = readFileSync(join(__dirname, '..', 'dist', 'server', 'validate.js'), 'utf8');
    expect(validate).not.toMatch(/^["']use client["']/);
    expect(validate).not.toMatch(/from\s*["'](react|react-dom|zustand)(\/[^"']*)?["']/);
    expect(validate).toContain('validateValues');
  });
});

describe('validateValues', () => {
  it('checks the declared rules and conditions, and keeps only what is shown', async () => {
    const schema: FormSchema = {
      id: 'v',
      version: '1',
      fields: [
        { id: 'a', name: 'code', type: 'text', props: { required: true }, validation: [{ type: 'minLength', value: 3, message: 'Too short' }] },
        {
          id: 'b',
          name: 'note',
          type: 'text',
          props: { required: true },
          conditions: [{ when: { field: 'code', operator: 'equals', value: 'show' }, then: { action: 'show' }, else: { action: 'hide' } }],
        },
      ],
    };
    expect(await validateValues(schema, { code: 'ab', note: '' })).toEqual({ valid: false, errors: { code: 'Too short' } });
    expect(await validateValues(schema, { code: 'abc', note: 'hidden' })).toEqual({ valid: true, values: { code: 'abc' }, errors: {} });
    expect((await validateValues(schema, { code: 'show', note: '' })).errors).toHaveProperty('note');
  });
});
