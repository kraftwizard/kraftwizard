import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * CellField - Table/grid cell container.
 *
 * Child fields arrive as already-rendered React nodes via `children`; the
 * renderer walks `field.children` and renders each one. An earlier version
 * expected a `FieldDefinition[]` plus a `renderContent` callback, which JSON
 * schemas cannot supply — so nested content never rendered.
 */
export function CellField({ field, children }: FieldComponentProps<void, 'cell'>) {
  const {
    colSpan = 1,
    rowSpan = 1,
    align = 'left',
    valign = 'top',
  } = field.props ?? {};

  return (
    <div
      className={cn(
        'kwf-cell',
        `kwf-cell-align-${align}`,
        `kwf-cell-valign-${valign}`,
        field.props?.className,
        field.className
      )}
      style={{
        gridColumn: colSpan > 1 ? `span ${colSpan}` : undefined,
        gridRow: rowSpan > 1 ? `span ${rowSpan}` : undefined,
        ...field.style,
      }}
    >
      {children}
    </div>
  );
}

export default CellField;
