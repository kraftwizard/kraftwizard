import { useMemo } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { blankTableRow, getFieldKey, normalizeOptions, tableHeaderRows, tableTotal, useEditable, useFormState, useLocale, useSectionScope, useT, type TableColumn } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { useItemKeys } from '../internal/itemKeys';
import { displayNumber } from '../internal/OutputValue';
import { ArrowDownIcon, ArrowUpIcon, CloseIcon } from '../internal/icons';

export { blankTableRow, type TableColumn };

type Row = Record<string, unknown>;
/**
 * TableField — rows of cells under typed columns; the value is an array of
 * row records keyed by column id.
 *
 * - Opens with `minRows` rows (it opened empty, showing only "Add row").
 * - Every cell control is named by its column and row; they had no label.
 * - Number columns store numbers (they stored strings), empty is `null`.
 * - Read-only is enforced for editing, adding, removing and reordering.
 *
 * A worksheet is a table too. `fixedRows` sets its rows, whose number can't
 * change; a column is filled by the person, preset (`kind: 'readOnly'`), or
 * worked out per row (`kind: 'computed'`, by the form, on a server as well);
 * `total` adds a footer and `columnGroups` headers above the columns. Such a
 * table turns into a card per row on a narrow form.
 */
export function TableField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
}: FieldComponentProps<Row[], 'table'>) {
  const {
    columns: columnsProp,
    minRows = 1,
    maxRows = 100,
    allowAdd = true,
    allowDelete = true,
    allowReorder = false,
    fixedRows,
    columnGroups,
    totalLabel,
  } = field.props ?? {};
  // Columns from JSON that are not a list draw no columns rather than failing.
  const columns: TableColumn[] = Array.isArray(columnsProp) ? columnsProp : [];
  const cols = columns as TableColumn[];
  const rows: Row[] = Array.isArray(value) ? value : [];
  const { canEdit, editableProps } = useEditable({ disabled, readOnly });
  const t = useT();
  const locale = useLocale();
  const scope = useSectionScope();
  const fixed = Array.isArray(fixedRows);
  const worksheet = fixed || cols.some((col) => col.kind || col.required);
  const canAdd = allowAdd && !fixed;
  const canDelete = allowDelete && !fixed;
  const canReorder = allowReorder && !fixed;
  const header = useMemo(() => tableHeaderRows(columnGroups, cols.length), [columnGroups, cols.length]);
  const noColumnRow = cols.length > 0 && header.covered.every(Boolean) && !(canReorder && canEdit) && !(canDelete && canEdit);
  const rowSpanOf = (cell: { rowSpan: number }, depth: number) => (noColumnRow && depth + cell.rowSpan > header.rows.length ? cell.rowSpan - 1 : cell.rowSpan);
  const hasTotals = cols.some((col) => col.total);

  // A cell's own error, by its item path, as a repeater's fields show theirs.
  const key = `${scope ? `${scope.key}.` : ''}${getFieldKey(field)}`;
  const errors = useFormState((s) => (worksheet ? s.errors : undefined));
  const touched = useFormState((s) => (worksheet ? s.touched : undefined));
  const setTouched = useFormState((s) => s.setTouched);
  const cellPath = (rowIndex: number, col: TableColumn) => `${key}.${rowIndex}.${col.id}`;
  // Leaving one cell checks the table: a cell nobody has reached shows nothing yet.
  const cellError = (rowIndex: number, col: TableColumn) => (touched?.[cellPath(rowIndex, col)] ? errors?.[cellPath(rowIndex, col)] : undefined);

  const blankRow = () => blankTableRow(cols);
  // `minRows` rows come with the form's starting values (the type's default
  // value); seeded on mount, they made a fresh form dirty and were gone
  // after a reset.
  const rowKeys = useItemKeys(rows.length);

  const update = (next: Row[]) => canEdit && onChange(next);
  const addRow = () => rows.length < Number(maxRows) && update([...rows, blankRow()]);
  const removeRow = (index: number) => {
    if (!canEdit || rows.length <= Number(minRows)) return;
    rowKeys.removed(index);
    update(rows.filter((_, i) => i !== index));
  };
  const moveRow = (from: number, to: number) => {
    if (!canEdit || to < 0 || to >= rows.length) return;
    const next = [...rows];
    [next[from], next[to]] = [next[to], next[from]];
    rowKeys.moved(from, to);
    update(next);
  };
  const setCell = (rowIndex: number, colId: string, cell: unknown) => {
    const next = [...rows];
    next[rowIndex] = { ...next[rowIndex], [colId]: cell };
    update(next);
  };

  /** A number with the column's decimals; anything else as it is. */
  const shown = (cell: unknown, col: TableColumn) => displayNumber(cell, col.decimals, locale);
  /** The column's full name: with the headers above it, on a card or to a screen reader. */
  const columnName = (col: TableColumn, index: number) => [...header.paths[index], header.covered[index] ? '' : col.header].filter(Boolean).join(' ');
  /** The row's name: its first read-only cell, when it has one. */
  const rowHeader = cols.findIndex((col) => col.kind === 'readOnly');
  const rowName = (row: Row, rowIndex: number) =>
    (rowHeader >= 0 && shown(row[cols[rowHeader].id], cols[rowHeader])) || `${t('ui.row', 'Row')} ${rowIndex + 1}`;

  const renderCell = (row: Row, rowIndex: number, col: TableColumn, colIndex: number) => {
    const cell = row[col.id];
    if (col.kind === 'readOnly' || col.kind === 'computed') {
      const text = shown(cell, col);
      const unit = text && col.unit ? <span className="kwf-table-unit"> {col.unit}</span> : null;
      return col.kind === 'computed' ? (
        <output className="kwf-table-output" aria-label={`${columnName(col, colIndex)}, ${rowName(row, rowIndex)}`}>
          {text}
          {unit}
        </output>
      ) : (
        <>
          {text}
          {unit}
        </>
      );
    }
    const invalid = Boolean(cellError(rowIndex, col));
    const common = {
      'aria-label': `${worksheet ? columnName(col, colIndex) : col.header}, ${worksheet ? rowName(row, rowIndex) : `${t('ui.row', 'Row')} ${rowIndex + 1}`}`,
      disabled,
      onBlur: worksheet
        ? () => {
            setTouched(cellPath(rowIndex, col));
            onBlur?.();
          }
        : onBlur,
      ...(worksheet ? { 'aria-invalid': invalid || undefined, 'aria-required': col.required || undefined } : {}),
    };
    switch (col.type) {
      case 'checkbox':
        return (
          <input
            type="checkbox"
            checked={cell === true}
            onChange={(e) => setCell(rowIndex, col.id, e.target.checked)}
            className="kwf-table-checkbox"
            {...common}
          />
        );
      case 'select':
        return (
          <select
            value={String(cell ?? '')}
            onChange={(e) => setCell(rowIndex, col.id, e.target.value)}
            className="kwf-table-select"
            {...common}
          >
            <option value="">{t('ui.select', 'Select…')}</option>
            {normalizeOptions(col.options).map((opt) => (
              <option key={String(opt.value)} value={String(opt.value)}>
                {opt.label}
              </option>
            ))}
          </select>
        );
      case 'number':
        return (
          <input
            type="number"
            step={worksheet ? 'any' : undefined}
            value={typeof cell === 'number' ? cell : ''}
            readOnly={readOnly}
            onChange={(e) => {
              const n = parseFloat(e.target.value);
              setCell(rowIndex, col.id, e.target.value === '' || Number.isNaN(n) ? null : n);
            }}
            className="kwf-table-input"
            {...common}
          />
        );
      default:
        return (
          <input
            type={col.type === 'date' ? 'date' : 'text'}
            value={String(cell ?? '')}
            readOnly={readOnly}
            onChange={(e) => setCell(rowIndex, col.id, e.target.value)}
            className="kwf-table-input"
            {...common}
          />
        );
    }
  };

  /** Roles a card layout's `display: block` would otherwise take off the cells. */
  const role = (name: string) => (worksheet ? { role: name } : {});
  const firstTotal = cols.findIndex((col) => col.total);

  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="kwf-table-field" asGroup>
      {(a11y) => (
        <div className={cn('kwf-table-wrapper', worksheet && 'kwf-table-wrapper-worksheet')}>
          <table
            className={cn('kwf-table', worksheet && 'kwf-table-worksheet')}
            aria-labelledby={a11y.labelId}
            aria-invalid={a11y.inputProps['aria-invalid']}
            aria-errormessage={a11y.inputProps['aria-errormessage']}
            aria-describedby={a11y.inputProps['aria-describedby']}
            // No aria-readonly here: a group or a table does not take it.
            aria-disabled={editableProps['aria-disabled']}
            {...role('table')}
          >
            <thead {...role('rowgroup')}>
              {/* With every column's header taken over by a group running
                  down to it, and no reorder or remove column, the columns'
                  row would have no cells, and a row with none is not a row:
                  it is left out, and the groups reaching it end a row sooner. */}
              {header.rows.map((cells, depth) => (
                <tr key={depth} {...role('row')}>
                  {cells.map((cell, index) => (
                    <th
                      key={index}
                      scope={cell.span > 1 ? 'colgroup' : 'col'}
                      colSpan={cell.span > 1 ? cell.span : undefined}
                      rowSpan={rowSpanOf(cell, depth) > 1 ? rowSpanOf(cell, depth) : undefined}
                      className="kwf-table-header-cell kwf-table-group-cell"
                      {...role('columnheader')}
                    >
                      {cell.header}
                    </th>
                  ))}
                </tr>
              ))}
              {noColumnRow ? null : (
              <tr {...role('row')}>
                {canReorder && canEdit ? (
                  <th className="kwf-table-header-cell kwf-table-reorder-col" scope="col" {...role('columnheader')}>
                    <span className="kwf-sr-only">{t('ui.reorder', 'Reorder')}</span>
                  </th>
                ) : null}
                {cols.map((col, index) =>
                  header.covered[index] ? null : (
                    <th key={col.id} scope="col" className="kwf-table-header-cell" style={{ width: col.width }} {...role('columnheader')}>
                      {col.header}
                      {col.required ? <span className="kwf-label-required" aria-hidden="true" /> : null}
                    </th>
                  )
                )}
                {canDelete && canEdit ? (
                  <th className="kwf-table-header-cell kwf-table-actions-col" scope="col" {...role('columnheader')}>
                    <span className="kwf-sr-only">{t('ui.remove', 'Remove')}</span>
                  </th>
                ) : null}
              </tr>
              )}
            </thead>
            <tbody {...role('rowgroup')}>
              {rows.map((row, rowIndex) => (
                <tr key={rowKeys.keys[rowIndex]} className="kwf-table-row" {...role('row')}>
                  {canReorder && canEdit ? (
                    <td className="kwf-table-cell kwf-table-reorder-cell" {...role('cell')}>
                      <button
                        type="button"
                        onClick={() => moveRow(rowIndex, rowIndex - 1)}
                        disabled={rowIndex === 0}
                        className="kwf-table-reorder-btn"
                        aria-label={`${t('ui.moveUp', 'Move up')} ${rowIndex + 1}`}
                      >
                        <ArrowUpIcon className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveRow(rowIndex, rowIndex + 1)}
                        disabled={rowIndex === rows.length - 1}
                        className="kwf-table-reorder-btn"
                        aria-label={`${t('ui.moveDown', 'Move down')} ${rowIndex + 1}`}
                      >
                        <ArrowDownIcon className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  ) : null}
                  {cols.map((col, colIndex) => {
                    const Cell = colIndex === rowHeader ? 'th' : 'td';
                    const message = cellError(rowIndex, col);
                    return (
                      <Cell
                        key={col.id}
                        className={cn('kwf-table-cell', col.kind === 'readOnly' && 'kwf-table-cell-fixed')}
                        {...(colIndex === rowHeader ? { scope: 'row' } : {})}
                        {...(worksheet ? { 'data-label': columnName(col, colIndex), role: colIndex === rowHeader ? 'rowheader' : 'cell' } : {})}
                      >
                        {renderCell(row, rowIndex, col, colIndex)}
                        {message ? <span className="kwf-table-cell-error">{message}</span> : null}
                      </Cell>
                    );
                  })}
                  {canDelete && canEdit ? (
                    <td className="kwf-table-cell kwf-table-actions-cell" {...role('cell')}>
                      <button
                        type="button"
                        onClick={() => removeRow(rowIndex)}
                        disabled={rows.length <= Number(minRows)}
                        className="kwf-table-delete-btn"
                        aria-label={`${t('ui.removeRow', 'Remove row')} ${rowIndex + 1}`}
                      >
                        <CloseIcon className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
            {hasTotals ? (
              <tfoot {...role('rowgroup')}>
                <tr className="kwf-table-total-row" {...role('row')}>
                  {canReorder && canEdit ? <td className="kwf-table-cell" {...role('cell')} /> : null}
                  {firstTotal > 0 ? (
                    <th scope="row" colSpan={firstTotal} className="kwf-table-cell kwf-table-total-label" {...role('rowheader')}>
                      {totalLabel || t('ui.total', 'Total')}
                    </th>
                  ) : null}
                  {cols.slice(firstTotal).map((col, offset) => {
                    const total = col.total ? tableTotal(rows, col) : null;
                    return (
                      <td key={col.id} className="kwf-table-cell kwf-table-total" data-label={firstTotal === 0 ? totalLabel || t('ui.total', 'Total') : columnName(col, firstTotal + offset)} {...role('cell')}>
                        {col.total ? (
                          <output aria-label={`${totalLabel || t('ui.total', 'Total')}, ${columnName(col, firstTotal + offset)}`}>
                            {/* A count is of cells, not of the column's unit: "3", never "3.00 mm". */}
                            {col.total === 'count' ? total : shown(total, col)}
                            {total !== null && col.unit && col.total !== 'count' ? <span className="kwf-table-unit"> {col.unit}</span> : null}
                          </output>
                        ) : null}
                      </td>
                    );
                  })}
                  {canDelete && canEdit ? <td className="kwf-table-cell" {...role('cell')} /> : null}
                </tr>
              </tfoot>
            ) : null}
          </table>
          {canAdd && canEdit && rows.length < Number(maxRows) ? (
            <button type="button" onClick={addRow} className={cn('kwf-table-add-btn')}>
              + {t('ui.addRow', 'Add row')}
            </button>
          ) : null}
        </div>
      )}
    </FieldWrapper>
  );
}

export default TableField;
