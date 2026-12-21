// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import type { ConditionalRule, FieldDefinition } from '@kraftwizard/forms-core';
import { evaluateFieldConditions } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import useBuilderStore from '../store';
import { PropertiesPanel } from './PropertiesPanel';

/**
 * "And", "or" and "otherwise" in the logic editor (F-W3).
 *
 * The engine evaluates a condition's `and` and `or` groups, nested, and a
 * rule's `else`; the editor could build none of them, and showed those a
 * schema held only as "kept as written". It builds, shows and edits them
 * now, at least one level deep, and leaves a rule it is not asked to change
 * exactly as it was.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const fields = (target: Partial<FieldDefinition> = {}): FieldDefinition[] => [
  { id: 'p', name: 'plan', type: 'text', props: { label: 'Plan' } },
  { id: 's', name: 'seats', type: 'number', props: { label: 'Seats' } },
  { id: 't', name: 'team', type: 'text', props: { label: 'Team name' }, ...target },
];

async function open(target: Partial<FieldDefinition> = {}) {
  useBuilderStore.setState({ schema: { id: 'f', version: '1', settings: {}, fields: fields(target) }, selectedFieldId: 't' });
  render(<PropertiesPanel />);
  fireEvent.click(screen.getByRole('tab', { name: 'Rules' }));
  await screen.findByRole('button', { name: '+ Add condition' });
}

const rule = (): ConditionalRule => useBuilderStore.getState().schema.fields[2].conditions![0];

describe('the logic editor', () => {
  it('builds "and", "or" and "otherwise", nested a level, and the rule does what it says', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: '+ Add condition' }));
    fireEvent.change(screen.getByLabelText('Compare with'), { target: { value: 'team' } });

    // And: seats is not empty.
    fireEvent.click(screen.getByRole('button', { name: 'Add a condition that must also hold to Condition 1' }));
    const and = screen.getByRole('group', { name: 'Condition 1, and 1' });
    fireEvent.change(within(and).getByLabelText('Field'), { target: { value: 'seats' } });
    fireEvent.change(within(and).getByLabelText('Operator'), { target: { value: 'isNotEmpty' } });

    // Or, nested inside the "and": seats is 0 — a level down.
    fireEvent.click(within(and).getByRole('button', { name: 'Add an alternative to Condition 1, and 1' }));
    const nested = screen.getByRole('group', { name: 'Condition 1, and 1, or 1' });
    fireEvent.change(within(nested).getByLabelText('Field'), { target: { value: 'plan' } });
    fireEvent.change(within(nested).getByLabelText('Compare with'), { target: { value: 'enterprise' } });

    // Otherwise: disable.
    fireEvent.change(screen.getByLabelText('Otherwise'), { target: { value: 'disable' } });

    expect(rule()).toEqual({
      when: {
        field: 'plan',
        operator: 'equals',
        value: 'team',
        and: [{ field: 'seats', operator: 'isNotEmpty', value: '', or: [{ field: 'plan', operator: 'equals', value: 'enterprise' }] }],
      },
      then: { action: 'show' },
      else: { action: 'disable' },
    });
    const run = (values: Record<string, unknown>) => evaluateFieldConditions([rule()], values);
    expect(run({ plan: 'team', seats: 3 })).toMatchObject({ visible: true });
    expect(run({ plan: 'team', seats: '' })).toMatchObject({ disabled: true });

    // Taking them away again leaves no empty lists, and no else.
    fireEvent.click(within(and).getByRole('button', { name: 'Remove Condition 1, and 1, or 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Condition 1, and 1' }));
    fireEvent.change(screen.getByLabelText('Otherwise'), { target: { value: '' } });
    expect(rule()).toEqual({ when: { field: 'plan', operator: 'equals', value: 'team' }, then: { action: 'show' } });
  });

  it('shows and edits the groups a schema already holds', async () => {
    const held: ConditionalRule = {
      when: { field: 'plan', operator: 'equals', value: 'a', or: [{ field: 'seats', operator: 'gt', value: '5' }] },
      then: { action: 'hide' },
      else: { action: 'setValue', value: 'x' },
    };
    await open({ conditions: [held] });
    const or = screen.getByRole('group', { name: 'Condition 1, or 1' });
    expect((within(or).getByLabelText('Field') as HTMLSelectElement).value).toBe('seats');
    expect((within(or).getByLabelText('Operator') as HTMLSelectElement).value).toBe('gt');
    expect(screen.getByLabelText('Value to set otherwise')).toHaveValue('x');

    fireEvent.change(within(or).getByLabelText('Compare with'), { target: { value: '9' } });
    expect(rule().when.or).toEqual([{ field: 'seats', operator: 'gt', value: '9' }]);
  });

  it('leaves a rule it is not asked to change exactly as it was', async () => {
    const held = {
      when: { value: 1, operator: 'gt', field: 'seats', and: [{ field: 'plan', operator: 'isEmpty' }], extra: true },
      else: { action: 'setProps', props: { placeholder: 'Now' } },
      then: { action: 'hide', target: 'plan' },
    } as unknown as ConditionalRule;
    await open({ conditions: [held] });
    // Another part of the rule edited: the rest keeps its keys, order and all.
    fireEvent.change(screen.getByLabelText('Then'), { target: { value: 'disable' } });
    expect(JSON.stringify(rule())).toBe(JSON.stringify({ ...held, then: { action: 'disable', target: 'plan' } }));
  });
});
