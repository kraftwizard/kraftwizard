// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import type { FieldDefinition, FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from '../FormBuilder';
import { createBuilderStore } from '../store';

/**
 * A worksheet's table in the inspector (AI-P0). A table's columns take a
 * kind, a formula, a unit, decimals and a total, and the table fixed rows and
 * column groups; the inspector edited a column's header and type and nothing
 * else, and had no control at all for `fixedRows` and `columnGroups`.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const table = (props: Record<string, unknown> = {}): FieldDefinition => ({
  id: 'readings',
  name: 'readings',
  type: 'table',
  props: {
    label: 'Readings',
    columns: [
      { id: 'tag', header: 'Tag', type: 'text', kind: 'readOnly' },
      { id: 'value', header: 'Value', type: 'number' },
      { id: 'error', header: 'Error', type: 'number', kind: 'computed', expression: 'value - 1' },
    ],
    ...props,
  },
});

async function open(field: FieldDefinition) {
  const schema: FormSchema = { id: 'sheet', version: '1', fields: [field] };
  const store = createBuilderStore({ autosave: false });
  render(<FormBuilder store={store} initialSchema={schema} />);
  act(() => store.getState().selectField(field.id));
  await screen.findByLabelText('Column 1 header');
  return store;
}

const props = (store: ReturnType<typeof createBuilderStore>) => store.getState().schema.fields[0].props as { columns: unknown[]; fixedRows?: unknown; columnGroups?: unknown };

describe('a table’s columns', () => {
  it('edits who fills a column, its unit, decimals, total and required', async () => {
    const store = await open(table());
    fireEvent.change(screen.getByLabelText('Column 2 unit'), { target: { value: 'mm' } });
    fireEvent.change(screen.getByLabelText('Column 2 decimals'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Column 2 total'), { target: { value: 'avg' } });
    fireEvent.click(within(screen.getByLabelText('Column 2 unit').closest('div')!.parentElement!).getByRole('checkbox'));
    expect(props(store).columns[1]).toEqual({ id: 'value', header: 'Value', type: 'number', unit: 'mm', decimals: 0, total: 'avg', required: true });

    // Back at their defaults, the keys go.
    fireEvent.change(screen.getByLabelText('Column 2 unit'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Column 2 decimals'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Column 2 total'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Column 2 is filled by'), { target: { value: 'readOnly' } });
    expect(props(store).columns[1]).toEqual({ id: 'value', header: 'Value', type: 'number', kind: 'readOnly' });
    fireEvent.change(screen.getByLabelText('Column 2 is filled by'), { target: { value: 'entry' } });
    expect(props(store).columns[1]).toEqual({ id: 'value', header: 'Value', type: 'number' });
  });

  it('shows what is wrong with a formula as it is typed, and drops it with the kind', async () => {
    const store = await open(table());
    const formula = screen.getByLabelText('Column 3 formula');
    expect(formula).toHaveValue('value - 1');
    expect(formula).not.toHaveAttribute('aria-invalid');

    fireEvent.change(formula, { target: { value: 'value ^ 2' } });
    expect(formula).toHaveAttribute('aria-invalid', 'true');
    expect(formula).toHaveAccessibleDescription(/\^ is bitwise XOR here/);
    fireEvent.change(formula, { target: { value: 'nothing + 1' } });
    expect(formula).not.toHaveAttribute('aria-invalid');
    expect(formula).toHaveAccessibleDescription(/No field has the id or name "nothing"/);

    fireEvent.change(screen.getByLabelText('Column 3 is filled by'), { target: { value: 'entry' } });
    expect(props(store).columns[2]).toEqual({ id: 'error', header: 'Error', type: 'number' });
    expect(screen.queryByLabelText('Column 3 formula')).toBeNull();
  });

  it('leaves a column it is not asked to change exactly as it was', async () => {
    const columns = [{ id: 'a', header: 'A', type: 'text', width: '4rem' }, { id: 'b', header: 'B', type: 'number' }];
    const store = await open(table({ columns }));
    fireEvent.change(screen.getByLabelText('Column 2 unit'), { target: { value: 'kg' } });
    expect(props(store).columns[0]).toBe(columns[0]);
  });
});

describe('a table’s fixed rows', () => {
  it('are a grid of presets by column, marking read-only and calculated columns', async () => {
    const store = await open(table());
    const grid = (await screen.findByText('Fixed rows')).closest('fieldset')!;
    fireEvent.click(within(grid).getByRole('button', { name: '+ Add row' }));
    fireEvent.click(within(grid).getByRole('button', { name: '+ Add row' }));
    expect(within(grid).getByRole('columnheader', { name: /Tag read-only/ })).toBeInTheDocument();
    expect(within(grid).getByRole('columnheader', { name: /Error calculated/ })).toBeInTheDocument();
    // A calculated cell has no preset to set.
    expect(within(grid).queryByRole('textbox', { name: 'Row 1, Error' })).toBeNull();
    expect(within(grid).queryByRole('spinbutton', { name: 'Row 1, Error' })).toBeNull();

    fireEvent.change(within(grid).getByRole('textbox', { name: 'Row 1, Tag' }), { target: { value: 'TT-101' } });
    fireEvent.change(within(grid).getByRole('spinbutton', { name: 'Row 2, Value' }), { target: { value: '0' } });
    expect(props(store).fixedRows).toEqual([{ tag: 'TT-101' }, { value: 0 }]);

    fireEvent.click(within(grid).getByRole('button', { name: 'Remove row 1' }));
    expect(props(store).fixedRows).toEqual([{ value: 0 }]);
    fireEvent.click(within(grid).getByRole('button', { name: 'Remove row 1' }));
    expect(props(store).fixedRows).toBeUndefined();
  });
});

describe('a table’s column groups', () => {
  it('writes one row of headers as a list, several as a list of lists, and none as nothing', async () => {
    const store = await open(table());
    const groups = (await screen.findByText('Column groups')).closest('fieldset')!;
    fireEvent.click(within(groups).getByRole('button', { name: '+ Add header row' }));
    const first = 'group 1 of header row 1';
    fireEvent.change(within(groups).getByRole('textbox', { name: `Header of ${first}` }), { target: { value: 'Measured' } });
    fireEvent.change(within(groups).getByRole('spinbutton', { name: `Columns across, ${first}` }), { target: { value: '2' } });
    expect(props(store).columnGroups).toEqual([{ header: 'Measured', span: 2 }]);

    fireEvent.change(within(groups).getByRole('spinbutton', { name: `Columns across, ${first}` }), { target: { value: '9' } });
    expect(within(groups).getByText('These span 9 columns; the table has 3.')).toBeInTheDocument();

    fireEvent.click(within(groups).getByRole('button', { name: '+ Add header row' }));
    expect(props(store).columnGroups).toEqual([[{ header: 'Measured', span: 9 }], [{ header: 'Group' }]]);

    fireEvent.click(within(groups).getByRole('button', { name: 'Remove group 1 of header row 2' }));
    expect(props(store).columnGroups).toEqual([{ header: 'Measured', span: 9 }]);
    fireEvent.click(within(groups).getByRole('button', { name: `Remove ${first}` }));
    expect(props(store).columnGroups).toBeUndefined();
  });

  it('shows the rows of headers a schema already holds', async () => {
    await open(table({ columnGroups: [[{ header: 'Top', span: 3 }], [{ header: 'Left', rowSpan: 2 }, { header: 'Right', span: 2 }]] }));
    const groups = (await screen.findByText('Column groups')).closest('fieldset')!;
    expect(within(groups).getByRole('group', { name: 'Header row 2' })).toBeInTheDocument();
    expect(within(groups).getByRole('spinbutton', { name: 'Rows down, group 1 of header row 2' })).toHaveValue(2);
  });
});
