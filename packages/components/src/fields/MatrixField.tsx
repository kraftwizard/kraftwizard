import type { FieldComponentProps, FieldDefinition, MatrixItem } from '@kraftwizard/forms-core';
import { useEditable, useT } from '@kraftwizard/forms-core';
import { FieldWrapper } from '../internal/FieldWrapper';

type Cell = string | number | null;

/**
 * Answers by row key: the chosen column (radio), the chosen columns
 * (checkbox), or the row's cells by column key (text, number, select).
 */
export type MatrixValue = Record<string, string | string[] | Record<string, Cell> | Cell>;

/** A row's or column's key: its `value`, or a bare label. */
const keyOf = (item: string | MatrixItem) => (typeof item === 'string' ? item : item.value);
const labelOf = (item: string | MatrixItem) => (typeof item === 'string' ? item : item.label);

const isRecord = (value: unknown): value is Record<string, Cell> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * One cell of a text, number or select matrix. Cells were stored flat as
 * `row-col`, where "A-B" + "C" and "A" + "B-C" were one key; they are now
 * nested under their row. A flat key from older answers is still read.
 */
function cellOf(value: MatrixValue, rowKey: string, colKey: string): Cell | undefined {
  const row = value[rowKey];
  if (isRecord(row) && colKey in row) return row[colKey];
  const flat = value[`${rowKey}-${colKey}`];
  return isRecord(flat) || Array.isArray(flat) ? undefined : flat;
}

/**
 * Whether a matrix leaves a row unanswered, for `required`: a required
 * survey grid passed with one row of five answered.
 */
export function isMatrixEmpty(value: unknown, field: FieldDefinition): boolean {
  const props = (field.props ?? {}) as { rows?: Array<string | MatrixItem>; columns?: Array<string | MatrixItem>; inputType?: string };
  const rows = (Array.isArray(props.rows) ? props.rows : []).map(keyOf);
  const columns = (Array.isArray(props.columns) ? props.columns : []).map(keyOf);
  const answers = isRecord(value) ? (value as MatrixValue) : {};
  if (!rows.length) return true;
  return rows.some((row) => {
    if (props.inputType === 'checkbox') return !(Array.isArray(answers[row]) && (answers[row] as string[]).length);
    if (!props.inputType || props.inputType === 'radio') return answers[row] === undefined || answers[row] === null || answers[row] === '';
    return !columns.some((col) => {
      const cell = cellOf(answers, row, col);
      return cell !== undefined && cell !== null && cell !== '';
    });
  });
}

/**
 * MatrixField - Grid-based input for surveys and multi-dimensional data.
 *
 * Options come from `field.props` (see `MatrixProps` in @kraftwizard/forms-core).
 */
export function MatrixField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
}: FieldComponentProps<MatrixValue, 'matrix'>) {
  // Browsers ignore `readonly` on radios and checkboxes; enforce it here.
  const { canEdit, editableProps } = useEditable({ disabled, readOnly });
  const t = useT();
  const {
    rows: rowsProp,
    columns: columnsProp,
    inputType = 'radio',
    selectOptions = [],
  } = field.props ?? {};
  // Rows and columns from JSON that are not lists draw an empty grid rather than failing.
  const rows: Array<string | MatrixItem> = Array.isArray(rowsProp) ? rowsProp : [];
  const columns: Array<string | MatrixItem> = Array.isArray(columnsProp) ? columnsProp : [];

  const matrixValue: MatrixValue = value ?? {};

  const handleCellChange = (rowKey: string, colKey: string, cellValue: unknown) => {
    if (!canEdit) return;
    if (inputType === 'radio') {
      // Radio: single selection per row
      onChange({ ...matrixValue, [rowKey]: colKey });
    } else if (inputType === 'checkbox') {
      // Checkbox: multiple selections per row
      const currentRowValue = Array.isArray(matrixValue[rowKey])
        ? (matrixValue[rowKey] as string[])
        : [];
      const newRowValue = currentRowValue.includes(colKey)
        ? currentRowValue.filter((v) => v !== colKey)
        : [...currentRowValue, colKey];
      onChange({ ...matrixValue, [rowKey]: newRowValue });
    } else {
      // Text/Number/Select: the cell, under its row. Numbers stay numbers
      // (they were stringified), and a cleared cell is null.
      const n = parseFloat(String(cellValue));
      const cell: Cell =
        inputType === 'number' ? (cellValue === '' || Number.isNaN(n) ? null : n) : String(cellValue);
      const row = isRecord(matrixValue[rowKey]) ? (matrixValue[rowKey] as Record<string, Cell>) : {};
      const next: MatrixValue = { ...matrixValue, [rowKey]: { ...row, [colKey]: cell } };
      delete next[`${rowKey}-${colKey}`];
      onChange(next);
    }
  };

  const getCellValue = (rowKey: string, colKey: string) => {
    if (inputType === 'radio') {
      return matrixValue[rowKey] === colKey;
    }
    if (inputType === 'checkbox') {
      const rowValue = matrixValue[rowKey];
      return Array.isArray(rowValue) && rowValue.includes(colKey);
    }
    return cellOf(matrixValue, rowKey, colKey) ?? '';
  };

  return (
    <FieldWrapper
      field={field}
      error={error}
      disabled={disabled}
      readOnly={readOnly}
      className="kwf-matrix-field"
      asGroup
    >
      {(a11y) => {
        const headerId = (colIdx: number) => `${a11y.inputId}-col-${colIdx}`;
        const rowHeaderId = (rowIdx: number) => `${a11y.inputId}-row-${rowIdx}`;

        return (
          <div className="kwf-matrix-wrapper">
            <table
              className="kwf-matrix-table"
              // No aria-readonly here: a group or a table does not take it.
              aria-disabled={editableProps['aria-disabled']}
              aria-labelledby={`${a11y.inputId}-label`}
              aria-invalid={a11y.inputProps['aria-invalid']}
              aria-errormessage={a11y.inputProps['aria-errormessage']}
              aria-describedby={a11y.inputProps['aria-describedby']}
            >
              <thead>
                <tr>
                  <th scope="col" className="kwf-matrix-header-cell kwf-matrix-row-header">
                    <span className="kwf-sr-only">{t('ui.item', 'Item')}</span>
                  </th>
                  {columns.map((col, idx) => (
                    <th
                      key={idx}
                      id={headerId(idx)}
                      scope="col"
                      className="kwf-matrix-header-cell"
                    >
                      {labelOf(col)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((rowItem, rowIdx) => {
                  const row = keyOf(rowItem);
                  return (
                    <tr key={rowIdx} className="kwf-matrix-row">
                      <th
                        id={rowHeaderId(rowIdx)}
                        scope="row"
                        className="kwf-matrix-row-header"
                      >
                        {labelOf(rowItem)}
                      </th>
                      {columns.map((colItem, colIdx) => {
                        const col = keyOf(colItem);
                        // Each cell control is named by its row and column headers,
                        // which is what makes a grid navigable by screen reader.
                        const labelledBy = `${rowHeaderId(rowIdx)} ${headerId(colIdx)}`;
                        const cellValue = getCellValue(row, col);

                        return (
                          <td key={colIdx} className="kwf-matrix-cell">
                            {inputType === 'radio' && (
                              <input
                                type="radio"
                                name={`${a11y.inputProps.name}-${rowIdx}`}
                                checked={cellValue as boolean}
                                onChange={() => handleCellChange(row, col, col)}
                                onBlur={onBlur}
                                disabled={disabled}
                                aria-labelledby={labelledBy}
                                className="kwf-matrix-radio"
                              />
                            )}
                            {inputType === 'checkbox' && (
                              <input
                                type="checkbox"
                                checked={cellValue as boolean}
                                onChange={() => handleCellChange(row, col, col)}
                                onBlur={onBlur}
                                disabled={disabled}
                                aria-labelledby={labelledBy}
                                className="kwf-matrix-checkbox"
                              />
                            )}
                            {(inputType === 'text' || inputType === 'number') && (
                              <input
                                type={inputType}
                                value={(cellValue as string | number | null) ?? ''}
                                onChange={(e) => handleCellChange(row, col, e.target.value)}
                                onBlur={onBlur}
                                disabled={disabled}
                                readOnly={readOnly}
                                aria-labelledby={labelledBy}
                                className="kwf-matrix-input"
                              />
                            )}
                            {inputType === 'select' && (
                              <select
                                value={cellValue as string}
                                onChange={(e) => handleCellChange(row, col, e.target.value)}
                                onBlur={onBlur}
                                disabled={disabled}
                                aria-labelledby={labelledBy}
                                className="kwf-matrix-select"
                              >
                                <option value="">{t('ui.select', 'Select…')}</option>
                                {selectOptions.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      }}
    </FieldWrapper>
  );
}

export default MatrixField;
