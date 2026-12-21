// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRef } from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm } from '../components';
import { registerFieldType } from '../registry';
import type { FieldComponentProps, FormSchema } from '../types/schema';
import type { FormHandle } from './KraftFormContext';

/**
 * Loading values into a form that is already showing (CORE-20).
 *
 * `initialValues` was read once, when the store was built, so the usual edit
 * flow — show the form, fetch the record, pass it in — left the form empty,
 * and there was no handle to load it any other way. A schema edit also made
 * the user's typing the reset target, so Reset restored it.
 */

function Stub({ field, value, onChange }: FieldComponentProps) {
  return (
    <label>
      {(field.props?.label as string) ?? field.id}
      <input value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

beforeEach(() => registerFieldType({ type: 'stub', component: Stub, label: 'Stub', defaultValue: '' }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const schema: FormSchema = {
  id: 'customer',
  version: '1',
  fields: [
    { id: 'name', name: 'name', type: 'stub', props: { label: 'Name' } },
    { id: 'city', name: 'city', type: 'stub', props: { label: 'City' } },
  ],
};
const valueOf = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
const type = (label: string, text: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: text } });

describe('initial values that arrive after the form is shown', () => {
  it('are loaded into a form nobody has edited', () => {
    const { rerender } = render(<KraftForm schema={schema} initialValues={{}} />);
    rerender(<KraftForm schema={schema} initialValues={{ name: 'Ada', city: 'London' }} />);
    expect(valueOf('Name')).toBe('Ada');
    expect(valueOf('City')).toBe('London');
  });

  it('do not overwrite what the user has typed', () => {
    const { rerender } = render(<KraftForm schema={schema} initialValues={{}} />);
    type('Name', 'Grace');
    rerender(<KraftForm schema={schema} initialValues={{ name: 'Ada' }} />);
    expect(valueOf('Name')).toBe('Grace');
  });

  it('are not reloaded when an equal object is passed again', () => {
    const { rerender } = render(<KraftForm schema={schema} initialValues={{ name: 'Ada' }} />);
    type('City', 'Paris');
    type('Name', 'Ada');
    rerender(<KraftForm schema={schema} initialValues={{ name: 'Ada' }} />);
    expect(valueOf('City')).toBe('Paris');
  });
});

describe('formRef', () => {
  it('loads a record, and a later reset returns to it', () => {
    const ref = createRef<FormHandle>();
    render(<KraftForm schema={schema} formRef={ref} />);
    act(() => ref.current!.reset({ name: 'Ada', city: 'London' }));
    expect(valueOf('Name')).toBe('Ada');
    type('Name', 'Grace');
    expect(ref.current!.getValues()).toEqual({ name: 'Grace', city: 'London' });
    act(() => ref.current!.reset());
    expect(valueOf('Name')).toBe('Ada');
  });

  it('sets values, validates and submits', async () => {
    const ref = createRef<FormHandle>();
    const onSubmit = vi.fn();
    render(<KraftForm schema={schema} formRef={ref} handlers={{ onSubmit }} />);
    act(() => ref.current!.setValues({ city: 'Oslo' }));
    expect(valueOf('City')).toBe('Oslo');
    await act(async () => {
      expect(await ref.current!.validate()).toBe(true);
      await ref.current!.submit();
    });
    expect(onSubmit).toHaveBeenCalledWith({ name: '', city: 'Oslo' });
  });
});

describe('reset after the schema changes', () => {
  it('returns to the initial values, not to what was typed', () => {
    const ref = createRef<FormHandle>();
    const { rerender } = render(<KraftForm schema={schema} initialValues={{ name: 'Ada' }} formRef={ref} />);
    type('Name', 'Grace');
    const extended = { ...schema, fields: [...schema.fields, { id: 'zip', name: 'zip', type: 'stub', props: { label: 'Zip' } }] };
    rerender(<KraftForm schema={extended} initialValues={{ name: 'Ada' }} formRef={ref} />);
    // The edit keeps the user's input…
    expect(valueOf('Name')).toBe('Grace');
    // …and Reset goes back to the host's values.
    act(() => ref.current!.reset());
    expect(valueOf('Name')).toBe('Ada');
  });
});

describe('reset wired straight to a button', () => {
  it('ignores the click event it is handed', () => {
    const ref = createRef<FormHandle>();
    render(<KraftForm schema={schema} initialValues={{ name: 'Ada' }} formRef={ref} />);
    type('Name', 'Grace');
    // As `onClick={reset}` calls it, from code without types.
    act(() => (ref.current!.reset as (event: unknown) => void)(new MouseEvent('click')));
    expect(valueOf('Name')).toBe('Ada');
    expect(ref.current!.getValues()).toEqual({ name: 'Ada', city: '' });
  });
});
