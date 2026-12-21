import type { FieldDefinition, TableColumnGroup, TableColumnSpec } from '../types/schema';
import { hasOwn, isRecord, writeOwn, type Values } from './valuePath';

export type TableColumn = TableColumnSpec;

type Row = Values;

const columnsOf = (field: Pick<FieldDefinition, 'props'>): TableColumn[] => {
  const columns = field.props?.columns;
  return Array.isArray(columns) ? columns.filter((column): column is TableColumn => isRecord(column) && typeof column.id === 'string') : [];
};

const fixedRowsOf = (field: Pick<FieldDefinition, 'props'>): unknown[] | undefined => {
  const rows = field.props?.fixedRows;
  return Array.isArray(rows) ? rows : undefined;
};

/** A new row: each column at its empty value. */
export const blankTableRow = (columns: unknown): Row =>
  // Columns from JSON that are not a list give an empty row: this runs while
  // the form's defaults are worked out, so throwing took the whole form down.
  Object.fromEntries(
    columnsOf({ props: { columns } }).map((column) => [column.id, column.type === 'checkbox' ? false : column.type === 'number' || column.kind === 'computed' ? null : ''])
  );

/** The rows a table starts with: its fixed rows, or `minRows` blank ones. */
export function tableRows(props: Record<string, unknown> = {}): Row[] {
  const fixed = fixedRowsOf({ props });
  if (fixed) return fixed.map((preset) => ({ ...blankTableRow(props.columns), ...(isRecord(preset) ? preset : {}) }));
  return Array.from({ length: Math.max(0, Number(props.minRows) || 0) }, () => blankTableRow(props.columns));
}

/**
 * A table's rows as a request may not change them: as many as `fixedRows`,
 * the read-only cells as preset, and only the other cells taken from `value`.
 * Computed cells are left for the form to work out.
 */
export function withFixedRows(field: Pick<FieldDefinition, 'props'>, value: unknown): unknown {
  const fixed = fixedRowsOf(field);
  if (!fixed) return value;
  const rows = Array.isArray(value) ? value : [];
  const columns = columnsOf(field);
  return tableRows(field.props).map((start, index) => {
    const sent = rows[index];
    const row: Row = {};
    for (const column of columns) {
      if (column.kind === 'computed') continue;
      const entered = column.kind !== 'readOnly' && isRecord(sent) && hasOwn(sent, column.id);
      writeOwn(row, column.id, entered ? sent[column.id] : start[column.id]);
    }
    return row;
  });
}

/**
 * A table's header rows, from `columnGroups`, with the columns each stands
 * above: spans read left to right, skipping columns a cell from the row above
 * still runs down. `paths` is the headers above each column, and `covered`
 * the columns whose own header a cell runs down over.
 */
export function tableHeaderRows(groups: unknown, columnCount: number) {
  const list = Array.isArray(groups) ? groups : [];
  const levels: Array<Array<Partial<TableColumnGroup>>> = list.length && Array.isArray(list[0]) ? list : list.length ? [list] : [];
  const busy = Array.from({ length: columnCount }, () => 0);
  const paths: string[][] = Array.from({ length: columnCount }, () => []);
  const rows = levels.map((level, depth) => {
    let column = 0;
    return level.map((cell) => {
      while (busy[column] > depth) column += 1;
      const span = Math.max(1, Number(cell.span) || 1);
      // Down to the columns' own headers at most: a group set to run down
      // more rows than there are left a header row with no cells at all.
      const rowSpan = Math.min(Math.max(1, Number(cell.rowSpan) || 1), levels.length - depth + 1);
      for (let at = column; at < column + span && at < columnCount; at++) {
        busy[at] = depth + rowSpan;
        paths[at].push(String(cell.header ?? ''));
      }
      column += span;
      return { header: String(cell.header ?? ''), span, rowSpan };
    });
  });
  return { rows, paths, covered: busy.map((until) => until > levels.length) };
}

/** A cell with something in it, by the rule `required` uses: unticked is blank for a tick box, and only for one. */
function isFilled(cell: unknown, column: TableColumn): boolean {
  if (cell === undefined || cell === null || (typeof cell === 'string' && cell.trim() === '') || Number.isNaN(cell)) return false;
  return column.type !== 'checkbox' || cell !== false;
}

/**
 * What a table's footer shows for a column; `null` with no readings. Blanks
 * count for nothing. `count` is how many cells are filled, in a column of any
 * type, so 0 is an answer; the others read numbers. A number column counts
 * only numbers, so `count` is what `avg` divides by.
 */
export function tableTotal(rows: unknown[], column: TableColumn): number | null {
  const cells = rows.map((row) => (isRecord(row) && hasOwn(row, column.id) ? row[column.id] : undefined)).filter((cell) => isFilled(cell, column));
  const numbers = cells.filter((cell) => Number.isFinite(Number(cell))).map(Number);
  if (column.total === 'count') return column.type === 'number' || (!column.type && column.kind === 'computed') ? numbers.length : cells.length;
  if (!numbers.length) return null;
  if (column.total === 'min') return numbers.reduce((a, b) => Math.min(a, b));
  if (column.total === 'max') return numbers.reduce((a, b) => Math.max(a, b));
  const sum = numbers.reduce((a, b) => a + b, 0);
  return column.total === 'avg' ? sum / numbers.length : sum;
}

/** Whether `expression` names `id`, as a whole word. */
const names = (expression: string, id: string) =>
  expression.split(/[^\w$-]+/).includes(id) || expression.includes(`"${id}"`) || expression.includes(`'${id}'`);

/**
 * The fields of a table's row, so its rows go through what a repeater's do:
 * computed per row, validated, recomputed on a server. A table of plain text
 * and number columns has none, and stays a value the store doesn't look into.
 */
export function tableItemFields(field: FieldDefinition): FieldDefinition[] | undefined {
  const columns = columnsOf(field);
  if (!fixedRowsOf(field) && !columns.some((column) => column.kind || column.required)) return undefined;
  return columns.map((column) => {
    const item: FieldDefinition = {
      id: column.id,
      name: column.id,
      type: column.type ?? (column.kind === 'computed' ? 'number' : 'text'),
      props: { label: column.header, required: column.required, options: column.options },
    };
    if (column.kind === 'computed') {
      item.computed = {
        expression: String(column.expression ?? ''),
        // A row isn't worked out until its readings are in: blank isn't 0.
        blankWhen: columns.filter((other) => other !== column && names(String(column.expression ?? ''), other.id)).map((other) => other.id),
      };
    }
    return item;
  });
}
