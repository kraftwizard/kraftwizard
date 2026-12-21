import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon } from '../internal/icons';

/**
 * HeaderCellField - Table/grid header cell.
 *
 * Sorting is expressed declaratively via `props.sortable` / `props.sortDirection`;
 * an `onSort` callback was previously expected as a top-level prop, which a
 * JSON schema has no way to supply.
 */
export function HeaderCellField({ field }: FieldComponentProps<void, 'headerCell'>) {
  const {
    label,
    colSpan = 1,
    rowSpan = 1,
    align = 'left',
    sortable = false,
    sortDirection = null,
  } = field.props ?? {};

  return (
    <div
      className={cn(
        'kwf-header-cell',
        `kwf-cell-align-${align}`,
        sortable && 'kwf-header-cell-sortable',
        field.props?.className,
        field.className
      )}
      style={{
        gridColumn: colSpan > 1 ? `span ${colSpan}` : undefined,
        gridRow: rowSpan > 1 ? `span ${rowSpan}` : undefined,
        ...field.style,
      }}
      // No role="columnheader": that role requires a row ancestor, and this
      // renders as a standalone div. aria-sort is only meaningful with it.
      data-sort={sortable ? (sortDirection ?? 'none') : undefined}
    >
      <span className="kwf-header-cell-label">{label}</span>
      {sortable && (
        <span className="kwf-header-cell-sort inline-flex" aria-hidden="true">
          {sortDirection === 'asc' && <ArrowUpIcon className="w-3 h-3" />}
          {sortDirection === 'desc' && <ArrowDownIcon className="w-3 h-3" />}
          {!sortDirection && <ChevronDownIcon className="w-3 h-3 opacity-50" />}
        </span>
      )}
    </div>
  );
}

export default HeaderCellField;
