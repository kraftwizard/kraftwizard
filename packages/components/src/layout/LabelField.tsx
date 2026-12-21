import { forwardRef } from 'react';
import * as Label from '@radix-ui/react-label';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * LabelField Component
 * Static text label for display
 */
export const LabelField = /* @__PURE__ */ forwardRef<HTMLLabelElement, FieldComponentProps<void, 'label'>>(
  function LabelField({ field }, ref) {
    const { label, htmlFor, required } = field.props || {};

    return (
      <Label.Root
        ref={ref}
        htmlFor={htmlFor}
        className={cn(
          'kwf-label-field block text-sm font-medium text-kwf-text',
          required && "after:content-['_*'] after:text-kwf-error-text",
          field.className
        )}
        style={field.style}
      >
        {label}
      </Label.Root>
    );
  }
);

export default LabelField;

