// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { KraftForm } from '../components/KraftForm';
import { registerFieldType } from '../registry';
import type { FieldComponentProps, FieldDefinition } from '../types';

/**
 * A keystroke re-renders the fields it can affect, not the form (ARCH-02).
 *
 * Every field subscribed to the whole values object, for its conditions, and
 * was handed a fresh field object and `onChange` on each render: typing one
 * character in a 50-field form re-rendered all 50 components — conditions,
 * expressions and heavy widgets (rich text, signatures, calendars, maps)
 * re-ran on every key press. This counts renders in a 300-field form.
 */

const renders = new Map<string, number>();

function Counted({ field, value, onChange, disabled }: FieldComponentProps) {
  // By key: the id a component gets carries the form's DOM-id prefix.
  const key = field.name ?? field.id;
  renders.set(key, (renders.get(key) ?? 0) + 1);
  return (
    <input
      aria-label={key}
      value={(value as string) ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

beforeAll(() => registerFieldType({ type: 'counted', component: Counted, label: 'Counted' }));
beforeEach(() => renders.clear());
afterEach(cleanup);

const plain = (i: number): FieldDefinition => ({ id: `f${i}`, name: `f${i}`, type: 'counted' });

function rerenderedBy(fields: FieldDefinition[], act: () => void): string[] {
  const before = new Map(renders);
  act();
  return fields.map((f) => f.id).filter((id) => renders.get(id) !== before.get(id));
}

describe('typing in one field', () => {
  it('re-renders that field alone in a 300-field form', () => {
    const fields = Array.from({ length: 300 }, (_, i) => plain(i));
    render(<KraftForm schema={{ id: 'big', version: '1', fields }} />);

    const changed = rerenderedBy(fields, () =>
      fireEvent.change(screen.getByLabelText('f150'), { target: { value: 'a' } })
    );
    expect(changed).toEqual(['f150']);
  });

  it('re-renders a field whose condition reads it — and only when the outcome changes', () => {
    const fields: FieldDefinition[] = [
      plain(0),
      {
        id: 'f1',
        name: 'f1',
        type: 'counted',
        conditions: [{ when: { field: 'f0', operator: 'equals', value: 'x' }, then: { action: 'disable' } }],
      },
      ...Array.from({ length: 20 }, (_, i) => plain(i + 2)),
    ];
    render(<KraftForm schema={{ id: 'cond', version: '1', fields }} />);
    const f0 = screen.getByLabelText('f0');

    // f1's condition reads f0, but "y" leaves it enabled: nothing to redraw.
    expect(rerenderedBy(fields, () => fireEvent.change(f0, { target: { value: 'y' } }))).toEqual(['f0']);

    expect(rerenderedBy(fields, () => fireEvent.change(f0, { target: { value: 'x' } }))).toEqual(['f0', 'f1']);
    expect(screen.getByLabelText('f1')).toBeDisabled();
  });

  it('re-renders fields inside a container without re-rendering their siblings', () => {
    registerFieldType({
      type: 'countedGroup',
      component: ({ children }: FieldComponentProps) => <fieldset>{children}</fieldset>,
      label: 'Group',
      isContainer: true,
    });
    const children = Array.from({ length: 30 }, (_, i) => plain(i));
    const fields: FieldDefinition[] = [{ id: 'group', type: 'countedGroup', children }];
    render(<KraftForm schema={{ id: 'nested', version: '1', fields }} />);

    const changed = rerenderedBy(children, () =>
      fireEvent.change(screen.getByLabelText('f7'), { target: { value: 'a' } })
    );
    expect(changed).toEqual(['f7']);
  });
});
