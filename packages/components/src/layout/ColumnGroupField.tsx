import { forwardRef, type CSSProperties } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useChildConditions, useRenderMode } from '@kraftwizard/forms-core';
import { cn } from '../utils';

const GAPS: Record<number, string> = {
  0: 'gap-0',
  1: 'gap-1',
  2: 'gap-2',
  3: 'gap-3',
  4: 'gap-4',
  5: 'gap-5',
  6: 'gap-6',
  8: 'gap-8',
};

/** A column's width relative to its siblings: its `span`, a whole number from 1 to 12. */
function spanOf(props: Record<string, unknown> | undefined): number {
  const n = Math.round(Number(props?.span));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 12) : 1;
}

/**
 * ColumnGroupField — fields side by side.
 *
 * With column children the grid has one track per column on screen, each as
 * wide as the column's `span` (1–12) against the others'. It used
 * `props.columns` (default 2) while the designer adds and removes columns
 * without changing it, so a third column wrapped onto a row of its own; only
 * spans 1 to 6 meant anything; and a hidden column left a gap. Columns now
 * stack when the group is narrower than a phone, as they never did. A group
 * of cells keeps `columns` cells to a row — any number of them.
 */
export const ColumnGroupField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<void>>(
  function ColumnGroupField({ field, children }, ref) {
    const { columns = 2, gap = 4 } = field.props || {};
    const childFields = field.children ?? [];
    const states = useChildConditions(childFields);
    // The designer shows every column, its hidden ones included.
    const isDesign = useRenderMode().mode === 'design';

    const asColumns = childFields.length > 0 && childFields.every((child) => child.type === 'column');
    const template = asColumns
      ? childFields
          .filter((_, i) => isDesign || states[i]?.visible !== false)
          .map((child) => `minmax(0, ${spanOf(child.props)}fr)`)
          .join(' ') || 'minmax(0, 1fr)'
      : `repeat(${Math.max(1, Math.round(Number(columns)) || 2)}, minmax(0, 1fr))`;

    return (
      <div className={cn('kwf-column-group-container', asColumns && 'kwf-column-group--stacks')}>
        <div
          ref={ref}
          className={cn('kwf-column-group grid', GAPS[Number(gap)] ?? GAPS[4], field.className)}
          style={{ ...field.style, '--kwf-columns': template } as CSSProperties}
        >
          {children}
        </div>
      </div>
    );
  }
);

export default ColumnGroupField;
