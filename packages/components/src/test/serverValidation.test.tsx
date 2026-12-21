import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createRef } from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { KraftForm, registerValidator, type FieldDefinition, type FormHandle, type FormSchema } from '@kraftwizard/forms-core';
import { validateValues } from '@kraftwizard/forms-core/server/validate';
import { registerAllComponents } from '../register';

/**
 * A server checks a submission with the rules the form showed (SaaS need 28):
 * each case is submitted through the rendered `<KraftForm>` and through
 * `validateValues`, and both must reach the same errors, or the same values.
 */

beforeAll(() => {
  registerAllComponents();
  registerValidator('evenSeats', (value) => (typeof value === 'number' && value % 2 ? 'Seats come in pairs' : undefined));
});
afterEach(cleanup);

const form = (...fields: FieldDefinition[]): FormSchema => ({ id: 'check', version: '1.0.0', fields });

interface Case {
  name: string;
  schema: FormSchema;
  values: Record<string, unknown>;
}

const CASES: Case[] = [
  {
    name: 'required, through props and as a rule',
    schema: form(
      { id: 'a', name: 'fullName', type: 'text', props: { label: 'Name', required: true } },
      { id: 'b', name: 'company', type: 'text', props: { label: 'Company' }, validation: [{ type: 'required', message: 'Company, please' }] }
    ),
    values: { fullName: '', company: '   ' },
  },
  {
    name: 'lengths',
    schema: form({
      id: 'a',
      name: 'code',
      type: 'text',
      props: { label: 'Code' },
      validation: [{ type: 'minLength', value: 4 }, { type: 'maxLength', value: 6 }],
    }),
    values: { code: 'ab' },
  },
  {
    name: 'number bounds, declared and from props',
    schema: form(
      { id: 'a', name: 'seats', type: 'number', props: { label: 'Seats', min: 2, max: 500 } },
      { id: 'b', name: 'age', type: 'number', props: { label: 'Age' }, validation: [{ type: 'max', value: 120, message: 'Too old' }] }
    ),
    values: { seats: 1, age: 130 },
  },
  {
    name: 'email, URL and phone, implied by the type and declared',
    schema: form(
      { id: 'a', name: 'email', type: 'email', props: { label: 'Email' } },
      { id: 'b', name: 'site', type: 'url', props: { label: 'Website' } },
      { id: 'c', name: 'phone', type: 'text', props: { label: 'Phone' }, validation: [{ type: 'phone' }] }
    ),
    values: { email: 'not an address', site: 'nowhere', phone: 'call me' },
  },
  {
    name: 'a pattern',
    schema: form({
      id: 'a',
      name: 'invoice',
      type: 'text',
      props: { label: 'Invoice' },
      validation: [{ type: 'pattern', value: '^INV-\\d{4}$', message: 'Use INV-0000' }],
    }),
    values: { invoice: 'INV-12' },
  },
  {
    name: 'date limits',
    schema: form(
      { id: 'a', name: 'start', type: 'date', props: { label: 'Start' }, validation: [{ type: 'minDate', value: '2026-01-10' }] },
      { id: 'b', name: 'end', type: 'date', props: { label: 'End' }, validation: [{ type: 'maxDate', value: '2026-01-20' }] }
    ),
    values: { start: '2026-01-05', end: '2026-02-01' },
  },
  {
    name: 'a custom validator',
    schema: form({ id: 'a', name: 'seats', type: 'number', props: { label: 'Seats' }, validation: [{ type: 'custom', validator: 'evenSeats' }] }),
    values: { seats: 3 },
  },
  {
    name: 'a required field that conditions hide is neither checked nor kept',
    schema: form(
      { id: 'a', name: 'plan', type: 'select', props: { label: 'Plan', options: [{ value: 'pro', label: 'Pro' }, { value: 'team', label: 'Team' }] } },
      {
        id: 'b',
        name: 'company',
        type: 'text',
        props: { label: 'Company', required: true },
        conditions: [{ when: { field: 'plan', operator: 'equals', value: 'team' }, then: { action: 'show' }, else: { action: 'hide' } }],
      }
    ),
    values: { plan: 'pro', company: 'Left over from Team' },
  },
  {
    name: 'the same field, shown',
    schema: form(
      { id: 'a', name: 'plan', type: 'select', props: { label: 'Plan', options: [{ value: 'pro', label: 'Pro' }, { value: 'team', label: 'Team' }] } },
      {
        id: 'b',
        name: 'company',
        type: 'text',
        props: { label: 'Company', required: true },
        conditions: [{ when: { field: 'plan', operator: 'equals', value: 'team' }, then: { action: 'show' }, else: { action: 'hide' } }],
      }
    ),
    values: { plan: 'team', company: '' },
  },
  {
    name: 'values that pass',
    schema: form(
      { id: 'a', name: 'email', type: 'email', props: { label: 'Email', required: true } },
      { id: 'b', name: 'seats', type: 'number', props: { label: 'Seats', min: 1 } }
    ),
    values: { email: 'ada@example.com', seats: 4 },
  },
];

/** What the rendered form reports on submit. */
async function throughTheRenderer(schema: FormSchema, values: Record<string, unknown>) {
  let errors: Record<string, string> | undefined;
  let submitted: Record<string, unknown> | undefined;
  const ref = createRef<FormHandle>();
  render(
    <KraftForm
      schema={schema}
      initialValues={values}
      formRef={ref}
      handlers={{ onError: (e) => void (errors = e), onSubmit: (v) => void (submitted = v) }}
    />
  );
  await act(() => ref.current!.submit());
  return errors ? { valid: false, errors } : { valid: true, values: submitted ?? {}, errors: {} };
}

describe('validateValues checks a submission as the form does', () => {
  it.each(CASES.map((c) => [c.name, c] as const))('%s', async (_, { schema, values }) => {
    const browser = await throughTheRenderer(schema, values);
    const server = await validateValues(schema, values);
    expect(server).toEqual(browser);
  });

  it('reports every failing rule kind, so the cases above test something', async () => {
    const failing = await Promise.all(CASES.slice(0, 7).map((c) => validateValues(c.schema, c.values)));
    expect(failing.every((result) => !result.valid)).toBe(true);
    const hidden = await validateValues(CASES[7].schema, CASES[7].values);
    expect(hidden).toEqual({ valid: true, values: { plan: 'pro' }, errors: {} });
  });

  it('answers in the language asked for', async () => {
    const { errors } = await validateValues(CASES[0].schema, CASES[0].values, { locale: 'es' });
    const english = (await validateValues(CASES[0].schema, CASES[0].values)).errors;
    expect(errors.fullName).toBeTruthy();
    expect(errors.fullName).not.toBe(english.fullName);
  });
});
