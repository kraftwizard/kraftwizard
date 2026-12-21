import { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * ColumnField — one column of a ColumnGroupField. Its `span` is its width
 * relative to the other columns; the group lays out the tracks, so any span
 * from 1 to 12 counts (only 1 to 6 used to map to anything).
 */
export const ColumnField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<void>>(
  function ColumnField({ field, children }, ref) {
    return (
      <div ref={ref} className={cn('kwf-column min-w-0', field.className)} style={field.style}>
        {children}
      </div>
    );
  }
);

export default ColumnField;
