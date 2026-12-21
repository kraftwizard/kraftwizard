import { describe, expect, it } from 'vitest';
import { blankTableRow, tableHeaderRows, tableTotal, type TableColumn } from './tableColumns';

/** The footer's number for one column over these cells, row by row. */
const total = (column: Omit<TableColumn, 'id' | 'header'>, cells: unknown[]) =>
  tableTotal(cells.map((cell) => ({ a: cell })), { id: 'a', header: 'A', ...column });

const count = (type: TableColumn['type'] | undefined, cells: unknown[], more: Partial<TableColumn> = {}) => total({ ...(type ? { type } : {}), total: 'count', ...more }, cells);

describe('a table footer’s count', () => {
  it.each([
    ['text', ['red', '', null, undefined, 'blue'], 2],
    ['no type, which is text', ['red', '', 'blue'], 2],
    ['select', ['yes', '', 'no', null], 2],
    ['date', ['2026-03-01', '', '2026-03-02', '2026-03-03'], 3],
    ['number', [1, null, 0, undefined, 2.5], 3],
    ['checkbox', [true, false, true, false, undefined], 2],
  ] as const)('counts the filled cells of a %s column', (name, cells, expected) => {
    const type = name.startsWith('no type') ? undefined : (name as TableColumn['type']);
    expect(count(type, [...cells])).toBe(expected);
  });

  it('counts text that reads as neither a number nor a blank, which it used to leave out', () => {
    expect(count('text', ['pass', 'fail', 'pass'])).toBe(3);
    expect(count('select', ['opt1', 'opt2'])).toBe(2);
    expect(count('date', ['2026-03-01'])).toBe(1);
  });

  it('counts a filled 0 and a select’s No, which aren’t blank', () => {
    expect(count('number', [0, 0])).toBe(2);
    expect(count('text', ['0'])).toBe(1);
    expect(count('select', [false, 'yes'])).toBe(2);
  });

  it('leaves out what isn’t a number in a number column, so it’s what avg divides by', () => {
    const cells = [4, 'x', 8, Number.NaN, Infinity];
    expect(count('number', cells)).toBe(2);
    expect(total({ type: 'number', total: 'avg' }, cells)).toBe(6);
  });

  it('counts a computed column’s numbers, typed or not, and leaves its blanks out', () => {
    expect(count(undefined, [2, null, 3], { kind: 'computed' })).toBe(2);
    expect(count('number', [2, null, 3], { kind: 'computed' })).toBe(2);
    expect(count('text', ['12.50', null], { kind: 'computed' })).toBe(1);
  });

  it('counts read-only presets as it counts anything', () => {
    expect(count('text', ['00:00', '00:30'], { kind: 'readOnly' })).toBe(2);
  });

  it('is 0, not "no readings", with nothing filled: a blank row counts for nothing', () => {
    for (const type of ['text', 'number', 'select', 'checkbox', 'date'] as const) {
      const column = { id: 'a', header: 'A', type, total: 'count' } as const;
      expect(tableTotal([blankTableRow([column]), blankTableRow([column])], column)).toBe(0);
    }
    expect(count('text', [])).toBe(0);
  });

  it('reads a cell of spaces as `required` does: blank, so neither counted nor read as 0', () => {
    expect(count('text', ['  ', '\t', 'x'])).toBe(1);
    expect(total({ type: 'text', total: 'sum' }, ['  ', '2'])).toBe(2);
    expect(total({ type: 'text', total: 'avg' }, ['  ', '4'])).toBe(4);
    expect(total({ type: 'text', total: 'min' }, [' ', '4'])).toBe(4);
  });

  it('skips rows that aren’t records', () => {
    expect(tableTotal([null, 'x', { a: 'y' }], { id: 'a', header: 'A', total: 'count' })).toBe(1);
  });

  it('reads only its own keys', () => {
    expect(tableTotal([{}, {}], { id: 'constructor', header: 'A', total: 'count' })).toBe(0);
  });
});

describe('the other footer totals', () => {
  it('still read numbers, with blanks counting for nothing', () => {
    const cells = [2, null, '', 4];
    expect(total({ type: 'number', total: 'sum' }, cells)).toBe(6);
    expect(total({ type: 'number', total: 'avg' }, cells)).toBe(3);
    expect(total({ type: 'number', total: 'min' }, cells)).toBe(2);
    expect(total({ type: 'number', total: 'max' }, cells)).toBe(4);
  });

  it('have no answer with no readings', () => {
    for (const sum of ['sum', 'avg', 'min', 'max'] as const) expect(total({ type: 'number', total: sum }, [null, ''])).toBeNull();
    expect(total({ type: 'text', total: 'sum' }, ['red'])).toBeNull();
  });
});

describe('a table’s header rows', () => {
  it('reads one row of groups, or a list of rows, with the columns each stands above', () => {
    const layout = tableHeaderRows([[{ header: 'When', rowSpan: 3 }, { header: 'Trial', span: 2 }], [{ header: 'A' }, { header: 'B' }]], 3);
    expect(layout.rows).toEqual([[{ header: 'When', span: 1, rowSpan: 3 }, { header: 'Trial', span: 2, rowSpan: 1 }], [{ header: 'A', span: 1, rowSpan: 1 }, { header: 'B', span: 1, rowSpan: 1 }]]);
    expect(layout.paths).toEqual([['When'], ['Trial', 'A'], ['Trial', 'B']]);
    expect(layout.covered).toEqual([true, false, false]);
    expect(tableHeaderRows([{ header: 'Trial', span: 2 }], 2).rows).toEqual([[{ header: 'Trial', span: 2, rowSpan: 1 }]]);
  });

  it('runs a group down to the columns’ own headers at most (QA)', () => {
    // One row of groups and the columns' row make two: three rows down left the
    // columns' row with nothing in it.
    const layout = tableHeaderRows([{ header: 'Readings', span: 3, rowSpan: 3 }], 3);
    expect(layout.rows).toEqual([[{ header: 'Readings', span: 3, rowSpan: 2 }]]);
    expect(layout.covered).toEqual([true, true, true]);
  });

  it('has none with no groups, and takes what JSON gives it', () => {
    expect(tableHeaderRows(undefined, 2)).toEqual({ rows: [], paths: [[], []], covered: [false, false] });
    expect(tableHeaderRows('nonsense', 1).rows).toEqual([]);
    expect(tableHeaderRows([{ span: 'x', rowSpan: 0 }], 1).rows).toEqual([[{ header: '', span: 1, rowSpan: 1 }]]);
  });
});
