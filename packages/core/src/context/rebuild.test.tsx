// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { createRef } from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm } from '../components';
import { registerFieldType } from '../registry';
import { createFormStore } from '../store';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FormHandle } from './KraftFormContext';
import type { FieldComponentProps } from '../types';
import type { FieldDefinition, FormSchema } from '../types/schema';

/**
 * A form rebuilt for a changed schema — the workflow editor's settings help
 * arriving after the user has started — kept the typed values but dropped
 * touched state and errors: a field blurred before the help arrived lost its
 * error, and an error from the server stopped blocking the submit.
 */

function Text({ field, value, onChange, onBlur, error }: FieldComponentProps) {
  return (
    <div>
      <label>
        {String(field.props?.label)}
        <input value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
      </label>
      {error ? <span role="alert">{`${String(field.props?.label)}: ${error}`}</span> : null}
    </div>
  );
}

beforeAll(() => registerFieldType({ type: 'rbText', component: Text, label: 'Text', defaultValue: '' }));
afterEach(cleanup);

const field = (name: string, help?: string): FieldDefinition => ({
  id: name,
  name,
  type: 'rbText',
  props: { label: name, helperText: help },
  validation: [{ type: 'required', message: 'Required' }],
});

const form = (fields: FieldDefinition[]): FormSchema => ({ id: 'settings', version: '1', fields });

describe('a form rebuilt for a changed schema', () => {
  it('keeps the error of a field blurred before the change', async () => {
    const { rerender } = render(<KraftForm schema={form([field('url'), field('token')])} />);
    await act(async () => void fireEvent.blur(screen.getByLabelText('url')));
    expect(screen.getByRole('alert').textContent).toBe('url: Required');

    // The help arrives: the same form, a new schema object with new content.
    rerender(<KraftForm schema={form([field('url', 'The endpoint to call'), field('token')])} />);
    expect(screen.getByRole('alert').textContent).toBe('url: Required');
  });

  it('keeps an error from the server blocking the submit, and drops state of a field that is gone', async () => {
    const onSubmit = vi.fn();
    const ref = createRef<FormHandle>();
    const { rerender } = render(<KraftForm schema={form([field('url'), field('token')])} formRef={ref} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('url'), { target: { value: 'https://a.example' } });
    fireEvent.change(screen.getByLabelText('token'), { target: { value: 't' } });
    act(() => ref.current!.setErrors({ url: 'Not reachable', token: 'Expired' }));

    rerender(<KraftForm schema={form([field('url', 'help')])} formRef={ref} onSubmit={onSubmit} />);
    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual(['url: Not reachable']);
    await act(async () => {
      await ref.current!.submit().catch(() => {});
    });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('url: Not reachable');
  });

  it('keeps a repeater row’s state, and drops a row field that is gone', () => {
    const registry = new FieldTypeRegistry();
    registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });
    registry.register({ type: 'repeater', component: (() => null) as never, label: 'Rows', category: 'structure', isContainer: true, ownsChildValues: true, defaultValue: [] });
    const rows: FieldDefinition = { id: 'r', name: 'lines', type: 'repeater', children: [{ id: 's', name: 'sku', type: 'text' }] };
    const before = createFormStore(form([rows]), { registry });
    before.getState().setTouched('lines.0.sku');
    before.getState().setTouched('lines.0.gone');
    const after = createFormStore(form([rows, { id: 'n', name: 'note', type: 'text' }]), { registry, from: before });
    const touched = Object.entries(after.getState().touched).filter(([, value]) => value);
    expect(touched).toEqual([['lines.0.sku', true]]);
  });
});
