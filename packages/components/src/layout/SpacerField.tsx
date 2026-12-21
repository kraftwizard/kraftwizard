import { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useRenderMode } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * SpacerField Component
 * Empty space for layout purposes
 */
export const SpacerField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<void>>(
  function SpacerField({ field }, ref) {
    const isDesign = useRenderMode().mode === 'design';
    const { height = '16px', width } = field.props || {};

    return (
      <div
        ref={ref}
        // Invisible by design at runtime — which on the canvas made it an
        // empty card nobody could identify. The designer shows its extent.
        className={cn('kwf-spacer', isDesign && 'kwf-spacer--design', field.className)}
        style={{
          height: height as string,
          width: width as string,
          ...field.style,
        }}
        aria-hidden="true"
      >
        {isDesign && <span className="kwf-spacer-label">Spacer</span>}
      </div>
    );
  }
);

export default SpacerField;

