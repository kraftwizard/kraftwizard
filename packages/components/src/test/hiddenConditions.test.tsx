import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createRef } from 'react';
import { render, cleanup, act, screen } from '@testing-library/react';
import { KraftForm, setExpressionEvaluator, type FormHandle, type FormSchema } from '@kraftwizard/forms-core';
import { validateValues } from '@kraftwizard/forms-core/server/validate';
import { evaluateExpression } from '@kraftwizard/expressions';
import { registerAllComponents } from '../register';

/**
 * A hidden field reads as empty to conditions and computed fields, and so
 * does one hidden because of it, in the browser and on a server alike
 * (F-04). A hidden tick box still holding its default `true` kept the field
 * it controls required where nobody could see it; and a server, sent no
 * value for the hidden box, filled in its default and rejected what the
 * browser had accepted.
 */

beforeAll(() => {
  registerAllComponents();
  setExpressionEvaluator(evaluateExpression);
});
afterEach(cleanup);

const COMPANY: FormSchema = {
  id: 'signup',
  version: '1.0.0',
  fields: [
    { id: 'kind', name: 'kind', type: 'select', props: { label: 'Kind', options: ['business', 'personal'] } },
    {
      id: 'hasCompany',
      name: 'hasCompany',
      type: 'checkbox',
      defaultValue: true,
      props: { label: 'Has a company' },
      conditions: [{ when: { field: 'kind', operator: 'equals', value: 'business' }, then: { action: 'show' }, else: { action: 'hide' } }],
    },
    {
      id: 'companyName',
      name: 'companyName',
      type: 'text',
      props: { label: 'Company name', required: true },
      conditions: [{ when: { field: 'hasCompany', operator: 'equals', value: true }, then: { action: 'show' }, else: { action: 'hide' } }],
    },
  ],
};

/** The rendered form after `steps` of edits, submitted. */
async function browser(schema: FormSchema, steps: Array<Record<string, unknown>>) {
  let errors: Record<string, string> | undefined;
  let submitted: Record<string, unknown> | undefined;
  const ref = createRef<FormHandle>();
  render(<KraftForm schema={schema} formRef={ref} handlers={{ onError: (e) => void (errors = e), onSubmit: (v) => void (submitted = v) }} />);
  for (const step of steps) act(() => ref.current!.setValues(step));
  await act(() => ref.current!.submit());
  return { errors, submitted };
}

describe('a hidden field read by a condition (F-04)', () => {
  it('reads as empty, so what it controls is hidden too, in the browser and on the server', async () => {
    // Business, untick the box, then switch to personal: the box hides with `false` in it.
    const edited = await browser(COMPANY, [{ kind: 'business' }, { hasCompany: false }, { kind: 'personal' }]);
    expect(edited.errors).toBeUndefined();
    expect(await validateValues(COMPANY, edited.submitted!)).toEqual({ valid: true, values: edited.submitted, errors: {} });
    cleanup();

    // Personal from the start: the box hides holding its default `true`.
    const untouched = await browser(COMPANY, [{ kind: 'personal' }]);
    expect(untouched.errors).toBeUndefined();
    expect(screen.queryByLabelText(/Company name/)).toBeNull();
    expect(untouched.submitted).toEqual({ kind: 'personal' });
    expect(await validateValues(COMPANY, untouched.submitted!)).toEqual({ valid: true, values: { kind: 'personal' }, errors: {} });
  });

  it('still drives what it controls while it is shown, on both sides', async () => {
    const shown = await browser(COMPANY, [{ kind: 'business' }]);
    expect(shown.errors).toHaveProperty('companyName');
    expect((await validateValues(COMPANY, { kind: 'business' })).errors).toHaveProperty('companyName');
  });

  it('reads as empty to a computed field, which the browser and the server compute alike', async () => {
    const schema: FormSchema = {
      id: 'quote',
      version: '1.0.0',
      fields: [
        { id: 'plan', name: 'plan', type: 'select', props: { label: 'Plan', options: ['free', 'paid'] } },
        {
          id: 'seats',
          name: 'seats',
          type: 'number',
          props: { label: 'Seats' },
          conditions: [{ when: { field: 'plan', operator: 'equals', value: 'paid' }, then: { action: 'show' }, else: { action: 'hide' } }],
        },
        { id: 'total', name: 'total', type: 'number', props: { label: 'Total' }, computed: { expression: 'default(seats, 0) * 10', dependencies: ['seats'] } },
      ],
    };
    const result = await browser(schema, [{ plan: 'paid', seats: 4 }, { plan: 'free' }]);
    expect(result.submitted).toEqual({ plan: 'free', total: 0 });
    expect(await validateValues(schema, { plan: 'free', seats: 4 })).toEqual({ valid: true, values: { plan: 'free', total: 0 }, errors: {} });
  });
});
