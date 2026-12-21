// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm } from '../components';
import { componentRegistry, registerFieldType } from '../registry';
import type { FieldComponentProps } from '../types';

/**
 * With no component set registered — no `button` type to draw it with — the
 * default Submit button is a plain one, and still submits.
 */

function Text({ field, value, onChange }: FieldComponentProps) {
  return (
    <label>
      {String(field.props?.label)}
      <input value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

beforeAll(() => registerFieldType({ type: 'dsText', component: Text, label: 'Text', defaultValue: '' }));
afterEach(cleanup);

describe('the default Submit button without components', () => {
  it('is a plain submit button that validates and submits', async () => {
    expect(componentRegistry.get('button')).toBeUndefined();
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={{ id: 'f', version: '1', fields: [{ id: 'n', name: 'name', type: 'dsText', props: { label: 'Name' } }] }}
        onSubmit={onSubmit}
      />
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
    const submit = screen.getByRole('button', { name: 'Submit' });
    expect(submit).toHaveProperty('type', 'submit');
    await act(async () => void fireEvent.click(submit));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Ada' });
  });
});
