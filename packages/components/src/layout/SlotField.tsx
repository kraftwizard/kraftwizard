import { Children } from 'react';
import { useRenderMode, type FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * SlotField - Named slot for template composition.
 *
 * Child fields arrive as already-rendered React nodes via `children`. An
 * earlier version expected a `FieldDefinition[]` plus a `renderContent`
 * callback, which JSON schemas cannot supply.
 */
export function SlotField({ field, children }: FieldComponentProps<void, 'slot'>) {
  const { name = 'default', fallbackText } = field.props ?? {};

  const hasContent = Children.count(children) > 0;
  const isDesign = useRenderMode().mode === 'design';

  return (
    <div
      className={cn('kwf-slot', field.props?.className, field.className)}
      data-slot-name={name}
      style={field.style}
    >
      {hasContent ? (
        children
      ) : !isDesign ? (
        // An empty slot in a published form showed "Drop content here".
        fallbackText ?? null
      ) : (
        <div className="kwf-slot-empty">
          <span className="kwf-slot-empty-label">{fallbackText ?? `Slot: ${name}`}</span>
          <span className="kwf-slot-empty-hint">Drop content here</span>
        </div>
      )}
    </div>
  );
}

export default SlotField;
