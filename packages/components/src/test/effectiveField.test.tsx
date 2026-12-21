import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm, type FieldDefinition, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * What the screen shows and what the validator enforces are one thing
 * (CORE-05, CORE-06, CORE-07, CORE-29).
 *
 * The renderer merged condition overrides into what it drew; the store
 * validated the static props and looked only at visibility. The asterisk a
 * rule added was never enforced, a requirement a rule lifted still blocked, a
 * disabled required field blocked with nothing the user could do, and a value
 * typed into a field that was later hidden was still submitted.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const equals = (field: string, value: unknown) => ({ field, operator: 'equals' as const, value });

function schemaOf(fields: FieldDefinition[]): FormSchema {
  return {
    id: 'effective',
    version: '1',
    settings: {},
    fields: [...fields, { id: 'submit', type: 'button', props: { label: 'Submit', buttonType: 'submit' } }],
  };
}

function renderForm(fields: FieldDefinition[], initialValues: Record<string, unknown>) {
  const onSubmit = vi.fn();
  const onError = vi.fn();
  render(<KraftForm schema={schemaOf(fields)} initialValues={initialValues} handlers={{ onSubmit, onError }} />);
  return { onSubmit, onError };
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  });
}

const customerType: FieldDefinition = {
  id: 'type',
  name: 'customerType',
  type: 'text',
  props: { label: 'Customer type' },
};

describe('required set by a condition', () => {
  const vat: FieldDefinition = {
    id: 'vat',
    name: 'vatNumber',
    type: 'text',
    props: { label: 'VAT number' },
    conditions: [{ when: equals('customerType', 'business'), then: { action: 'setProps', props: { required: true } } }],
  };

  it('is marked and enforced alike (probe P3a)', async () => {
    const { onSubmit, onError } = renderForm([customerType, vat], { customerType: 'business' });
    expect(screen.getByLabelText(/VAT number/)).toHaveAttribute('aria-required', 'true');

    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith({ vatNumber: expect.any(String) });
  });

  it('is lifted on screen and in validation alike (probe P3b)', async () => {
    const relaxed: FieldDefinition = {
      ...vat,
      props: { label: 'VAT number', required: true },
      conditions: [
        { when: equals('customerType', 'personal'), then: { action: 'setProps', props: { required: false } } },
      ],
    };
    const { onSubmit } = renderForm([customerType, relaxed], { customerType: 'personal' });
    expect(screen.getByLabelText(/VAT number/)).not.toHaveAttribute('aria-required');

    await submit();
    expect(onSubmit).toHaveBeenCalled();
  });
});

describe('disabled by a condition (probe P2)', () => {
  it('does not block submit with an error on a control nobody can edit', async () => {
    const shipping: FieldDefinition = {
      id: 'ship',
      name: 'shippingAddress',
      type: 'text',
      props: { label: 'Shipping address', required: true },
      conditions: [{ when: equals('sameAsBilling', true), then: { action: 'disable' } }],
    };
    const same: FieldDefinition = {
      id: 'same',
      name: 'sameAsBilling',
      type: 'checkbox',
      props: { label: 'Same as billing' },
    };
    const { onSubmit, onError } = renderForm([same, shipping], { sameAsBilling: true });
    expect(screen.getByLabelText(/Shipping address/)).toBeDisabled();

    await submit();
    expect(onError).not.toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalledWith({ sameAsBilling: true, shippingAddress: '' });
  });
});

describe('enabled by a condition (CORE-29)', () => {
  it('enables a field its props disable', () => {
    const notes: FieldDefinition = {
      id: 'notes',
      name: 'notes',
      type: 'text',
      props: { label: 'Notes', disabled: true },
      conditions: [{ when: equals('customerType', 'business'), then: { action: 'enable' } }],
    };
    renderForm([customerType, notes], { customerType: 'business' });
    expect(screen.getByLabelText('Notes')).toBeEnabled();
  });
});

describe('hidden by a condition (probe P4)', () => {
  it('is not submitted, though typed while shown', async () => {
    const country: FieldDefinition = { id: 'c', name: 'country', type: 'text', props: { label: 'Country' } };
    const ssn: FieldDefinition = {
      id: 'ssn',
      name: 'ssn',
      type: 'text',
      props: { label: 'SSN' },
      conditions: [{ when: equals('country', 'US'), then: { action: 'show' } }],
    };
    const { onSubmit } = renderForm([country, ssn], { country: 'US' });

    fireEvent.change(screen.getByLabelText('SSN'), { target: { value: '123-45-6789' } });
    fireEvent.change(screen.getByLabelText('Country'), { target: { value: 'UK' } });
    expect(screen.queryByLabelText('SSN')).toBeNull();

    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ country: 'UK' });
  });
});
