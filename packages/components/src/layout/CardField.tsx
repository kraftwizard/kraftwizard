import { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { Heading, levelOf } from '../internal/heading';

/**
 * CardField Component
 * Card container for grouping fields
 */
export const CardField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<void, 'card'>>(
  function CardField({ field, children }, ref) {
    const {
      label,
      description,
      shadow = true,
      bordered = true,
    } = field.props || {};

    return (
      <div
        ref={ref}
        className={cn(
          'kwf-card bg-kwf-background rounded-lg',
          bordered && 'border border-kwf-border',
          shadow && 'shadow-kwf',
          field.className
        )}
        style={field.style}
      >
        {(label || description) && (
          <div className="kwf-card-header px-4 py-3 border-b border-kwf-border">
            {label && (
              <Heading level={levelOf(field.props?.headingLevel, 3)} className="text-base font-semibold text-kwf-text">
                {label}
              </Heading>
            )}
            {description && (
              <p className="text-sm text-kwf-text-secondary mt-1">{description}</p>
            )}
          </div>
        )}
        <div className="kwf-card-content p-4">{children}</div>
      </div>
    );
  }
);

export default CardField;

