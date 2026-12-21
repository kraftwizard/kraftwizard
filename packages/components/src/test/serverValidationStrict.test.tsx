import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createRef } from 'react';
import { render, cleanup, act } from '@testing-library/react';
import {
  FieldTypeRegistry,
  KraftForm,
  setExpressionEvaluator,
  type FieldDefinition,
  type FormHandle,
  type FormSchema,
} from '@kraftwizard/forms-core';
import { validateValues } from '@kraftwizard/forms-core/server/validate';
import { evaluateExpression } from '@kraftwizard/expressions';
import { builtInDescriptors, registerAllComponents } from '../register';

/**
 * A server's check fails closed (F-01). It used to accept what the browser
 * would not have sent: every rule off when the form opts out of validating
 * on submit, the client's own computed totals, keys no field holds, lists
 * and objects where text was expected, choices that are not options, and
 * schemas built to crash it. Each of those is refused here — and, in the
 * other direction, everything the rendered form submits for every built-in
 * type is still accepted, unchanged.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  setExpressionEvaluator(null);
});

const form = (fields: FieldDefinition[], settings?: FormSchema['settings']): FormSchema => ({ id: 'f', version: '1.0.0', fields, settings });
const field = (type: string, extra: Partial<FieldDefinition> = {}): FieldDefinition => ({ id: type, name: type, type, props: { label: type }, ...extra });

/** What the rendered form's submit hands `onSubmit`, or its errors. */
async function browser(schema: FormSchema, values: Record<string, unknown>) {
  let errors: Record<string, string> | undefined;
  let submitted: Record<string, unknown> | undefined;
  const ref = createRef<FormHandle>();
  render(<KraftForm schema={schema} initialValues={values} formRef={ref} handlers={{ onError: (e) => void (errors = e), onSubmit: (v) => void (submitted = v) }} />);
  await act(() => ref.current!.submit());
  cleanup();
  return { errors, submitted };
}

describe('validateValues fails closed (F-01)', () => {
  it('(a) checks every rule even when the form submits unchecked in the browser', async () => {
    const schema = form([field('email', { props: { label: 'Email', required: true } })], { validateOnSubmit: false });
    expect((await validateValues(schema, { email: 'not an address' })).errors).toHaveProperty('email');
    expect((await validateValues(schema, {})).errors).toHaveProperty('email');
  });

  it('(b) refuses to guess a computed field without an evaluator, and computes it with one', async () => {
    const schema = form([
      field('number', { id: 'qty', name: 'qty' }),
      { id: 'total', name: 'total', type: 'number', computed: { expression: 'qty * 100', dependencies: ['qty'] } },
    ]);
    await expect(validateValues(schema, { qty: 5, total: 1 })).rejects.toThrow(/setExpressionEvaluator/);
    setExpressionEvaluator(evaluateExpression);
    expect(await validateValues(schema, { qty: 5, total: 1 })).toEqual({ valid: true, values: { qty: 5, total: 500 }, errors: {} });
  });

  it('(c) keeps only what the form holds, in rows too, unless asked to keep the rest', async () => {
    const schema = form([
      field('text', { id: 'name', name: 'name' }),
      { id: 'lines', name: 'lines', type: 'repeater', children: [field('text', { id: 'sku', name: 'sku' })] },
    ]);
    const request = JSON.parse('{"name":"Ada","role":"admin","__proto__":{"polluted":true},"constructor":{"prototype":{"x":1}},"lines":[{"sku":"A1","price":0}]}');
    const result = await validateValues(schema, request);
    expect(result).toEqual({ valid: true, values: { name: 'Ada', lines: [{ sku: 'A1' }] }, errors: {} });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect((await validateValues(schema, { name: 'Ada', role: 'admin' }, { keepUnknownKeys: true })).values).toHaveProperty('role', 'admin');
  });

  it('(d) knows the built-in types’ own rules with no components registered', async () => {
    const empty = new FieldTypeRegistry();
    const schema = form([
      field('checkbox', { id: 'terms', name: 'terms', props: { label: 'Terms', required: true } }),
      field('email'),
      field('url'),
      field('number', { props: { label: 'Seats', max: 10 } }),
      { id: 'lines', name: 'lines', type: 'repeater', props: { minItems: 2 }, children: [field('text', { id: 'sku', name: 'sku', props: { label: 'SKU', required: true } })] },
      field('heading', { name: 'title', props: { text: 'Not a value' } }),
    ]);
    const result = await validateValues(schema, { terms: false, email: 'bad', url: 'javascript:alert(1)', number: 11, lines: [{ sku: '' }], title: 'smuggled' }, { registry: empty });
    expect(Object.keys(result.errors).sort()).toEqual(['email', 'lines', 'lines.0.sku', 'number', 'terms', 'url']);
    // The same with the components registered: the table and the components agree.
    const registered = await validateValues(schema, { terms: false, email: 'bad', url: 'javascript:alert(1)', number: 11, lines: [{ sku: '' }], title: 'smuggled' });
    expect(Object.keys(registered.errors).sort()).toEqual(Object.keys(result.errors).sort());
  });

  it.each([
    ['a list where text goes, past maxLength', field('text', { validation: [{ type: 'maxLength', value: 10 }] }), ['x'.repeat(1000), 'y']],
    ['an object where text goes, past maxLength', field('text', { validation: [{ type: 'maxLength', value: 10 }] }), { html: '<img src=x onerror=alert(1)>' }],
    ['a list past a pattern', field('text', { validation: [{ type: 'pattern', value: '^\\d+$' }] }), ['<script>']],
    ['a list where an address goes', field('email'), ['not-an-email']],
    ['an object where an address goes', field('email'), { x: 1 }],
    ['text where a number goes', field('number', { validation: [{ type: 'max', value: 10 }] }), '99999'],
    ['a list of numbers past max', field('number', { validation: [{ type: 'max', value: 10 }] }), [99999]],
    ['text where a tick goes', field('checkbox'), 'yes'],
    ['a choice that is not an option', field('select', { props: { label: 'Plan', options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }] } }), 'zzz'],
    ['a radio answer that is not an option', field('radio', { props: { label: 'Plan', options: ['a', 'b'] } }), 'zzz'],
    ['one of several choices that is not an option', field('checkboxGroup', { props: { label: 'Topics', options: ['a', 'b'] } }), ['a', 'zzz']],
    ['a choice that is an object', field('select', { props: { label: 'Plan', options: ['a'] } }), { value: 'a' }],
    ['an empty object as an answer to a required question', field('text', { validation: [{ type: 'required' }] }), {}],
  ])('(e) refuses %s', async (_, definition, value) => {
    const result = await validateValues(form([definition]), { [definition.name!]: value });
    expect(result.valid).toBe(false);
    expect(result.errors).toHaveProperty(definition.name!);
  });

  it('(e) lets a field that allows its own answers take one', async () => {
    const select = field('select', { props: { label: 'Plan', options: ['a'], allowCustom: true } });
    expect((await validateValues(form([select]), { select: 'something else' })).valid).toBe(true);
  });

  it('(e) checks a choice against the options a condition gives the field', async () => {
    const schema = form([
      field('select', { id: 'country', name: 'country', props: { label: 'Country', options: ['uk', 'fr'] } }),
      field('select', {
        id: 'city',
        name: 'city',
        props: { label: 'City', options: ['London'] },
        conditions: [{ when: { field: 'country', operator: 'equals', value: 'fr' }, then: { action: 'setProps', props: { options: ['Paris'] } } }],
      }),
    ]);
    expect((await validateValues(schema, { country: 'fr', city: 'Paris' })).valid).toBe(true);
    expect((await validateValues(schema, { country: 'fr', city: 'London' })).errors).toHaveProperty('city');
  });

  it('(f) answers a malformed or hostile schema rather than throwing', async () => {
    let fields: unknown = [field('text', { name: 'leaf' })];
    for (let i = 0; i < 20_000; i++) fields = [{ id: `s${i}`, type: 'panel', children: fields }];
    let when: unknown = { field: 'a', operator: 'equals', value: 1 };
    for (let i = 0; i < 20_000; i++) when = { and: [when] };
    for (const schema of [
      { id: 'f', version: '1', fields: 'not a list' },
      { id: 'f', version: '1', fields: [{ id: 'a', name: 'a' }] },
      { id: 'f', version: '1', fields },
      { id: 'f', version: '1', fields: [field('text', { name: 'a' }), field('text', { name: 'b', conditions: [{ when, then: { action: 'show' } }] as never })] },
    ]) {
      const result = await validateValues(schema as never, { leaf: 'x' });
      expect(result.valid).toBe(false);
      expect(result.errors).toHaveProperty('_form');
    }
  });

  it('(f) answers values built to exhaust the stack, or not an object at all', async () => {
    let deep: unknown = 'x';
    for (let i = 0; i < 200_000; i++) deep = [deep];
    const schema = form([field('text', { name: 'a' })]);
    expect((await validateValues(schema, { a: deep } as never)).valid).toBe(false);
    expect((await validateValues(schema, ['a'] as never)).valid).toBe(false);
    expect((await validateValues(schema, null as never)).valid).toBe(false);
  });
});

// Renders and submits every built-in type: seconds of work, more on a loaded machine.
describe('what the rendered form submits, the server accepts unchanged (F-01)', { timeout: 60_000 }, () => {
  /** A value of each type as a person filling the form would leave it. */
  const SAMPLE: Record<string, unknown> = {
    text: 'Ada', textarea: 'Hello', number: 3, email: 'ada@example.com', password: 'secret-123', search: 'forms',
    phone: '+442071234567', url: 'https://example.com', numberFormat: 1250, patternFormat: '', select: undefined,
    checkbox: true, checkboxGroup: undefined, radio: undefined, switch: true, autocomplete: 'anything', tags: ['one', 'two'],
    multiselect: undefined, date: '2026-01-15', time: '09:30', datetime: '2026-01-15T09:30', dateRange: { start: '2026-01-01', end: '2026-01-05' },
    rating: 4, color: '#5b4cf0', richtext: '<p>Hi</p>', qrcode: '',
  };

  const inputTypes = builtInDescriptors.filter((d) => d.isInput !== false && !['button', 'reset'].includes(d.type));

  it.each([
    ['left as they start', false],
    ['filled in', true],
  ] as const)('for every built-in type, %s', async (_, filled) => {
    const fields = inputTypes.map((d) => ({
      id: d.type,
      name: d.type,
      type: d.type,
      props: { ...d.defaultProps, ...(d.a11yFixture as Record<string, unknown> | undefined) },
    })) as FieldDefinition[];
    const schema = form(fields);
    const values: Record<string, unknown> = {};
    if (filled) {
      for (const definition of fields) {
        const options = (definition.props?.options as Array<string | { value: unknown }> | undefined) ?? [];
        const first = options.length ? (typeof options[0] === 'string' ? options[0] : options[0].value) : undefined;
        const sample = definition.type in SAMPLE ? SAMPLE[definition.type] : undefined;
        if (sample !== undefined) values[definition.name!] = sample;
        else if (first !== undefined) values[definition.name!] = ['checkboxGroup', 'multiselect'].includes(definition.type) ? [first] : first;
      }
    }
    const { errors, submitted } = await browser(schema, values);
    expect(errors, 'the rendered form refused its own values').toBeUndefined();
    const server = await validateValues(schema, submitted!);
    expect(server).toEqual({ valid: true, values: submitted, errors: {} });
  });
});
