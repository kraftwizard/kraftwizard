import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createRef } from 'react';
import { render, screen, cleanup, fireEvent, act, within } from '@testing-library/react';
import { KraftForm, setExpressionEvaluator, type FormHandle, type FormSchema } from '@kraftwizard/forms-core';
import { validateValues } from '@kraftwizard/forms-core/server/validate';
import { evaluateExpression } from '@kraftwizard/expressions';
import { builtInDescriptors, registerAllComponents } from '../register';

/**
 * A worksheet is a table: fixed rows, preset, entered and computed columns, a
 * footer total, and formulas over it, worked out in the form and again on the
 * server. A made-up sheet of the same shape as a real one: readings every
 * half hour, weighted, added up, and two results from the total.
 */

beforeAll(() => {
  registerAllComponents();
  setExpressionEvaluator(evaluateExpression);
});
afterEach(cleanup);

const WEIGHTS = [1, 2, 2, 2, 2, 1];
const schema: FormSchema = {
  id: 'sheet',
  version: '1.0.0',
  fields: [
    { id: 'width', name: 'width', type: 'number', props: { label: 'Width', unit: 'mm' } },
    {
      id: 'readings',
      name: 'readings',
      type: 'table',
      props: {
        label: 'Readings',
        columns: [
          { id: 'minutes', header: 'Minutes', kind: 'readOnly', type: 'number' },
          { id: 'load', header: 'Load', type: 'number', unit: 'kN', required: true },
          { id: 'weight', header: 'Weight', kind: 'readOnly', type: 'number' },
          { id: 'weighted', header: 'Weighted', kind: 'computed', expression: 'load * weight', decimals: 1, total: 'sum' },
        ],
        fixedRows: WEIGHTS.map((weight, index) => ({ minutes: index * 30, weight })),
      },
    },
    { id: 'charge', name: 'charge', type: 'number', props: { label: 'Charge' }, computed: { expression: 'sumOf(readings, "weighted") * 900', blankWhen: ['readings.weighted'] } },
    { id: 'adjusted', name: 'adjusted', type: 'number', props: { label: 'Adjusted' }, computed: { expression: 'charge * (95 / width) ** 2', blankWhen: ['charge', 'width'] } },
  ],
};

const loads = [1.5, 2, 2.5, 3, 3.5, 4];
const filled = {
  width: 100,
  readings: loads.map((load, index) => ({ minutes: index * 30, weight: WEIGHTS[index], load })),
};
// By hand: 1.5 + 4 + 5 + 6 + 7 + 4 = 27.5; × 900 = 24,750; × (95/100)² = 22,336.875.
const TOTAL = 27.5;

const cell = (name: string) => screen.getByRole('spinbutton', { name }) as HTMLInputElement;

describe('a worksheet table in the form', () => {
  it('draws preset cells as text, with row and column headers, and no way to add or remove rows', () => {
    render(<KraftForm schema={schema} />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('rowheader').map((th) => th.textContent)).toEqual(['0', '30', '60', '90', '120', '150', 'Total']);
    expect(within(table).getByRole('columnheader', { name: 'Weighted' }).tagName).toBe('TH');
    expect(screen.queryByRole('button', { name: /add row/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /remove row/i })).toBeNull();
    expect(screen.getAllByRole('spinbutton')).toHaveLength(9); // width, six loads, and the two computed inputs
  });

  it('works out each row and the footer as readings go in, and leaves blanks blank', async () => {
    const ref = createRef<FormHandle>();
    render(<KraftForm schema={schema} formRef={ref} />);
    const output = (name: string) => screen.getByRole('status', { name });
    // Nothing entered: nothing worked out, not 0.
    expect(output('Weighted, 30').textContent).toBe('');
    expect(output('Total, Weighted').textContent).toBe('');
    expect(screen.getByLabelText('Charge')).toHaveProperty('value', '');

    fireEvent.change(cell('Load, 30'), { target: { value: '2' } });
    expect(output('Weighted, 30').textContent).toBe('4.0');
    expect(output('Weighted, 60').textContent).toBe('');
    expect(output('Total, Weighted').textContent).toBe('4.0');
    expect(screen.getByLabelText('Charge')).toHaveProperty('value', '3600');
    // The width is still blank: 95 / 0 is no answer.
    expect(screen.getByLabelText('Adjusted')).toHaveProperty('value', '');
    fireEvent.change(cell('Load, 30'), { target: { value: '' } });
    expect(output('Weighted, 30').textContent).toBe('');
    expect(screen.getByLabelText('Charge')).toHaveProperty('value', '');
  });

  it('shows a cell’s error once it is left, not on cells nobody has reached', async () => {
    render(<KraftForm schema={schema} />);
    await act(async () => {
      fireEvent.blur(cell('Load, 0'));
    });
    expect(cell('Load, 0')).toHaveProperty('ariaInvalid', 'true');
    expect(cell('Load, 30')).toHaveProperty('ariaInvalid', null);
    fireEvent.change(cell('Load, 0'), { target: { value: '1' } });
    await act(async () => {
      fireEvent.blur(cell('Load, 0'));
    });
    expect(cell('Load, 0')).toHaveProperty('ariaInvalid', null);
  });

  it('puts a cell’s own error on the cell', async () => {
    const ref = createRef<FormHandle>();
    render(<KraftForm schema={schema} formRef={ref} />);
    await act(async () => {
      await ref.current!.submit().catch(() => undefined);
    });
    expect(cell('Load, 0')).toHaveProperty('ariaInvalid', 'true');
    expect(screen.getAllByText(/required/i).length).toBeGreaterThan(0);
  });
});

describe('a worksheet on the server', () => {
  it('works it all out again, to the hand-worked figures, whatever the request says', async () => {
    const forged = {
      ...filled,
      charge: 1,
      adjusted: 2,
      readings: filled.readings.map((row) => ({ ...row, weighted: 999, weight: 99, minutes: 5 })).concat({ minutes: 999, weight: 1, load: 1, weighted: 1 } as never),
    };
    const result = await validateValues(schema, forged);
    expect(result.valid).toBe(true);
    const values = result.values as { readings: Array<Record<string, number>>; charge: number; adjusted: number };
    expect(values.readings).toHaveLength(6);
    expect(values.readings.map((row) => row.weighted)).toEqual([1.5, 4, 5, 6, 7, 4]);
    expect(values.readings.map((row) => row.weight)).toEqual(WEIGHTS);
    expect(values.readings.map((row) => row.minutes)).toEqual([0, 30, 60, 90, 120, 150]);
    expect(values.charge).toBe(TOTAL * 900);
    expect(values.adjusted).toBeCloseTo(22336.875, 6);
  });

  it('refuses a missing reading, by its cell, and doesn’t make up a result', async () => {
    const result = await validateValues(schema, { width: 100, readings: filled.readings.slice(0, 5) });
    expect(result.valid).toBe(false);
    expect(Object.keys(result.errors)).toEqual(['readings.5.load']);
  });

  it('keeps a read-only field at its preset, whatever a request sends', async () => {
    const preset: FormSchema = { id: 'p', version: '1', fields: [{ id: 'm', name: 'method', type: 'text', defaultValue: 'Method A', props: { label: 'Method', readOnly: true } }] };
    expect(await validateValues(preset, { method: 'Forged' })).toMatchObject({ valid: true, values: { method: 'Method A' } });
  });
});

describe('a plain table', () => {
  it('is drawn as it was: no roles, no footer, rows can be added', () => {
    const plain: FormSchema = { id: 't', version: '1', fields: [{ id: 't', name: 't', type: 'table', props: { label: 'T', columns: [{ id: 'a', header: 'A' }] } }] };
    const { container } = render(<KraftForm schema={plain} />);
    expect(container.querySelector('table')?.getAttribute('role')).toBeNull();
    expect(container.querySelector('tfoot')).toBeNull();
    expect(screen.getByRole('button', { name: /add row/i })).toBeTruthy();
  });
});

describe('what a worksheet shows beside the table', () => {
  it('draws a display-only computed value as a labelled result, with its unit and decimals', () => {
    const form: FormSchema = {
      id: 'r',
      version: '1',
      fields: [
        { id: 'a', name: 'a', type: 'number', defaultValue: 2.5, props: { label: 'A', unit: 'mm' } },
        { id: 'b', name: 'b', type: 'number', props: { label: 'Doubled', unit: 'mm', decimals: 2, displayOnly: true }, computed: { expression: 'a * 2' } },
        { id: 'c', name: 'c', type: 'text', props: { label: 'Note', displayOnly: true }, computed: { expression: 'a > 2 ? "High" : "Low"' } },
      ],
    };
    render(<KraftForm schema={form} />);
    expect(screen.getByLabelText('A').parentElement?.textContent).toBe('mm'); // the entry's unit, beside its input
    const output = screen.getByLabelText('Doubled');
    expect(output.tagName).toBe('OUTPUT');
    expect(output.textContent).toBe('5.00 mm');
    expect(screen.getByLabelText('Note').textContent).toBe('High');
  });

  it('shows a result without a double’s noise', async () => {
    const { displayNumber } = await import('../internal/OutputValue');
    expect(displayNumber(7776.000000000001, undefined, 'en')).toBe('7776');
    expect(displayNumber(0.1 + 0.2, undefined, 'en')).toBe('0.3');
    expect(displayNumber(7017.84, 0, 'en')).toBe('7018');
    expect(displayNumber(null, 2, 'en')).toBe('');
  });

  it('draws two rows of headers, and names a cell by all of them', () => {
    const form: FormSchema = {
      id: 'g',
      version: '1',
      fields: [
        {
          id: 'counts',
          name: 'counts',
          type: 'table',
          props: {
            label: 'Counts',
            columnGroups: [
              [{ header: 'Dilution', rowSpan: 3 }, { header: 'Warm', span: 4 }, { header: 'Cold', span: 2 }],
              [{ header: 'Neat', span: 2 }, { header: 'Tenth', span: 2 }, { header: 'Neat', span: 2 }],
            ],
            columns: [
              { id: 'name', header: 'Dilution', kind: 'readOnly' },
              { id: 'a', header: 'Plate 1', type: 'number' },
              { id: 'b', header: 'Plate 2', type: 'number' },
              { id: 'c', header: 'Plate 1', type: 'number' },
              { id: 'd', header: 'Plate 2', type: 'number' },
              { id: 'e', header: 'Plate 1', type: 'number' },
              { id: 'f', header: 'Plate 2', type: 'number' },
            ],
            fixedRows: [{ name: 'Count' }],
          },
        },
      ],
    };
    const { container } = render(<KraftForm schema={form} />);
    const rows = [...container.querySelectorAll('thead tr')].map((tr) => [...tr.querySelectorAll('th')].map((th) => `${th.textContent}:${th.colSpan}:${th.rowSpan}:${th.getAttribute('scope')}`));
    expect(rows[0]).toEqual(['Dilution:1:3:col', 'Warm:4:1:colgroup', 'Cold:2:1:colgroup']);
    expect(rows[1]).toEqual(['Neat:2:1:colgroup', 'Tenth:2:1:colgroup', 'Neat:2:1:colgroup']);
    expect(rows[2]).toHaveLength(6);
    expect(screen.getByRole('spinbutton', { name: 'Warm Tenth Plate 2, Count' })).toBeTruthy();
    expect(container.querySelector('td[data-label="Cold Neat Plate 1"]')).toBeTruthy();
  });

  it('honours read-only in a repeater’s items', () => {
    const form: FormSchema = {
      id: 'rep',
      version: '1',
      fields: [{ id: 'l', name: 'lines', type: 'repeater', defaultValue: [{ sku: 'A' }], props: { label: 'Lines', readOnly: true }, children: [{ id: 's', name: 'sku', type: 'text', props: { label: 'SKU' } }] }],
    };
    render(<KraftForm schema={form} />);
    expect(screen.getByLabelText('SKU')).toHaveProperty('readOnly', true);
  });

  it('writes a worksheet for an inbox or a CSV by its columns, with its totals', async () => {
    const format = builtInDescriptors.find((d) => d.type === 'table')!.formatValue!;
    const field = schema.fields[1];
    const rows = [{ minutes: 0, load: 1.5, weight: 1, weighted: 1.5 }, { minutes: 30, load: null, weight: 2, weighted: null }];
    expect(format(rows, field, 'en')).toBe('Minutes: 0, Load: 1.5 kN, Weight: 1, Weighted: 1.5 | Minutes: 30, Weight: 2 | Total: Weighted: 1.5');
  });
});

describe('a footer count, on a column of each type', () => {
  const columns = [
    { id: 'note', header: 'Note', type: 'text', total: 'count', unit: 'mm', decimals: 2 },
    { id: 'grade', header: 'Grade', type: 'select', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], total: 'count' },
    { id: 'seen', header: 'Seen', type: 'date', total: 'count' },
    { id: 'ok', header: 'OK', type: 'checkbox', total: 'count' },
    { id: 'load', header: 'Load', type: 'number', total: 'count', unit: 'kN', decimals: 1 },
    { id: 'twice', header: 'Twice', kind: 'computed', expression: 'load * 2', total: 'count' },
  ];
  const rows = [
    { note: 'x', grade: 'a', seen: '2026-03-01', ok: true, load: 0 },
    { note: '', grade: '', seen: '', ok: false, load: null },
    { note: 'y', grade: 'b', seen: '', ok: false, load: 2 },
  ];
  const sheet: FormSchema = { id: 'counts', version: '1.0.0', fields: [{ id: 'cells', name: 'cells', type: 'table', props: { label: 'Cells', fixedRows: [{}, {}, {}], columns } }] };

  it('shows how many cells are filled, as a plain number, in the form', () => {
    render(<KraftForm schema={sheet} initialValues={{ cells: rows }} />);
    const totals = [...document.querySelectorAll('tfoot output')].map((output) => output.textContent);
    expect(totals).toEqual(['2', '2', '1', '1', '2', '2']);
  });

  it('says the same in text, for a PDF or an export', () => {
    const format = builtInDescriptors.find((d) => d.type === 'table')!.formatValue!;
    expect(format(rows, sheet.fields[0], 'en')).toContain('Total: Note: 2, Grade: 2, Seen: 1, OK: 1, Load: 2');
  });

  it('is 0 before anything is filled in, not blank', () => {
    render(<KraftForm schema={sheet} />);
    expect([...document.querySelectorAll('tfoot output')].map((output) => output.textContent)).toEqual(['0', '0', '0', '0', '0', '0']);
  });
});
