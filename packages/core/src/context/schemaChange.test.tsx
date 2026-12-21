// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { KraftForm } from '../components';
import { registerFieldType } from '../registry';
import type { FieldComponentProps, FormSchema } from '../types/schema';

/**
 * A schema that changes without a version bump (CORE-09).
 *
 * The store was memoised on `id@version` only. A host that swaps a form's
 * content — a feature flag, a per-tenant field, a CMS edit — without bumping
 * the version got the new fields drawn over the old store's compiled rules: a
 * removed required field still blocked submit, invisibly, and a new field had
 * no default and no validation.
 */

function Stub({ field, value, onChange }: FieldComponentProps) {
  const label = (field.props?.label as string) ?? field.id;
  return (
    <label>
      {label}
      <input value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

beforeEach(() => registerFieldType({ type: 'stub', component: Stub, label: 'Stub', defaultValue: '' }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const form = (fields: FormSchema['fields'], id = 'tenant-form'): FormSchema => ({ id, version: '1', fields });
const required = [{ type: 'required' as const }];
const submit = () => fireEvent.submit(screen.getAllByRole('textbox')[0].closest('form')!);

describe('a schema whose content changes under the same id and version', () => {
  it('stops validating a field that was removed', async () => {
    const onSubmit = vi.fn();
    const { rerender } = render(
      <KraftForm
        schema={form([
          { id: 'name', name: 'name', type: 'stub', props: { label: 'Name' } },
          { id: 'vat', name: 'vat', type: 'stub', props: { label: 'VAT number' }, validation: required },
        ])}
        handlers={{ onSubmit }}
      />
    );
    rerender(
      <KraftForm
        schema={form([{ id: 'name', name: 'name', type: 'stub', props: { label: 'Name' } }])}
        handlers={{ onSubmit }}
      />
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ada' })));
  });

  it('validates a field that was added', async () => {
    const onSubmit = vi.fn();
    const { rerender } = render(
      <KraftForm schema={form([{ id: 'name', name: 'name', type: 'stub', props: { label: 'Name' } }])} handlers={{ onSubmit }} />
    );
    rerender(
      <KraftForm
        schema={form([
          { id: 'name', name: 'name', type: 'stub', props: { label: 'Name' } },
          { id: 'vat', name: 'vat', type: 'stub', props: { label: 'VAT number' }, validation: required },
        ])}
        handlers={{ onSubmit }}
      />
    );
    submit();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps what the user typed, even over the host’s initial values', () => {
    const fields = [{ id: 'name', name: 'name', type: 'stub', props: { label: 'Name' } }];
    const { rerender } = render(<KraftForm schema={form(fields)} initialValues={{ name: 'Initial' }} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Typed' } });

    rerender(
      <KraftForm
        schema={form([{ ...fields[0], props: { label: 'Full name' } }])}
        initialValues={{ name: 'Initial' }}
      />
    );
    expect(screen.getByLabelText('Full name')).toHaveProperty('value', 'Typed');
  });
});

describe('a different form', () => {
  it('starts from its own initial values rather than the last form’s input', () => {
    const fields = [{ id: 'email', name: 'email', type: 'stub', props: { label: 'Email' } }];
    const { rerender } = render(<KraftForm schema={form(fields, 'A')} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'typed-on-a@example.com' } });

    rerender(<KraftForm schema={form(fields, 'B')} initialValues={{ email: 'b@example.com' }} />);
    expect(screen.getByLabelText('Email')).toHaveProperty('value', 'b@example.com');
  });
});
