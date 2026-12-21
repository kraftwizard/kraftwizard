// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { createRef } from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm } from '../components';
import { FormRenderer } from './FormRenderer';
import { registerFieldType } from '../registry';
import { useKraftForm } from '../hooks/useKraftForm';
import type { FormHandle } from '../context';
import type { FieldComponentProps } from '../types';
import type { FormSchema } from '../types/schema';

/**
 * Content beside the fields, and errors from a server, without taking the
 * form apart. Children replaced the rendered form, so a host that needed
 * one element inside the provider — to call `useKraftForm().setErrors` —
 * had to render `<FormRenderer />` itself as well.
 */

function Text({ field, value, onChange, error }: FieldComponentProps) {
  return (
    <div>
      <label>
        {String(field.props?.label)}
        <input value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
      </label>
      {error ? <span role="alert">{error}</span> : null}
    </div>
  );
}

beforeAll(() => registerFieldType({ type: 'slotText', component: Text, label: 'Text', defaultValue: '' }));
afterEach(cleanup);

const schema: FormSchema = { id: 'f', version: '1', fields: [{ id: 'e', name: 'email', type: 'slotText', props: { label: 'Email' } }] };

function Status() {
  const { values } = useKraftForm();
  return <p data-testid="status">Sending as {String(values.email ?? '')}</p>;
}

describe('content beside the fields', () => {
  it('renders inside the form and its provider, around the fields and before Submit', () => {
    const { container } = render(<KraftForm schema={schema} beforeFields={<p>Required fields are marked</p>} afterFields={<Status />} />);
    const form = container.querySelector('form')!;
    const text = form.textContent!;
    expect(text.indexOf('Required fields are marked')).toBeLessThan(text.indexOf('Email'));
    expect(text.indexOf('Email')).toBeLessThan(text.indexOf('Sending as'));
    expect(text.indexOf('Sending as')).toBeLessThan(text.indexOf('Submit'));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    expect(screen.getByTestId('status').textContent).toBe('Sending as ada@example.com');
  });

  it('leaves children as they were: they still replace the form', () => {
    render(
      <KraftForm schema={schema}>
        <FormRenderer />
        <Status />
      </KraftForm>
    );
    expect(screen.getAllByLabelText('Email')).toHaveLength(1);
    expect(screen.getByTestId('status')).toBeTruthy();
  });
});

describe('errors from a server, through formRef', () => {
  it('shows them on their fields, blocks submit until the field changes, and clears with undefined', async () => {
    const form = createRef<FormHandle>();
    const onSubmit = vi.fn();
    render(<KraftForm schema={schema} formRef={form} onSubmit={onSubmit} />);
    act(() => form.current!.setErrors({ email: 'This address is already registered' }));
    expect(screen.getByRole('alert').textContent).toBe('This address is already registered');

    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Submit' })));
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.org' } });
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => form.current!.setErrors({ email: 'Again' }));
    act(() => form.current!.setErrors({ email: undefined }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
