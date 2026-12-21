import React, { forwardRef, useId } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { getFieldKey } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * ResetField - Form reset button
 */
export const ResetField = /* @__PURE__ */ forwardRef<HTMLButtonElement, FieldComponentProps<void, 'reset'>>(
  function ResetField({ field, disabled }, ref) {
    const generatedId = useId();
    const buttonId = field.id || generatedId;

    const {
      label = 'Reset Form',
      variant = 'secondary',
      size = 'md',
      fullWidth = false,
      confirmReset = false,
      confirmMessage = 'Are you sure you want to reset the form? All entered data will be lost.',
      onReset,
    } = field.props || {};

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (confirmReset) {
        const confirmed = window.confirm(confirmMessage as string);
        if (!confirmed) {
          e.preventDefault();
          return;
        }
      }

      // If custom reset handler provided, use it
      if (onReset && typeof onReset === 'function') {
        e.preventDefault();
        onReset();
      }
      // Otherwise, let native form reset handle it
    };

    return (
      <div
        className={cn(
          'kwf-field kwf-reset-field',
          fullWidth && 'kwf-full-width',
          field.className
        )}
      >
        <button
          ref={ref}
          type="reset"
          id={buttonId}
          name={getFieldKey(field)}
          onClick={handleClick}
          disabled={disabled}
          className={cn(
            'kwf-button',
            `kwf-button-${variant}`,
            `kwf-button-${size}`,
            fullWidth && 'kwf-button-full-width'
          )}
          style={field.style}
        >
          {label}
        </button>
      </div>
    );
  }
);

export default ResetField;

