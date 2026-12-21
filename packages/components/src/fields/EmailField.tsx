import { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

/**
 * EmailField — an email address input. Its format is checked by validation
 * (an implied `email` rule), not left to the browser.
 */
export const EmailField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<string>>(
  function EmailField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { placeholder, autoComplete = 'email' } = field.props || {};

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => (
          <input
            ref={ref}
            type="email"
            inputMode="email"
            {...a11y.inputProps}
            value={value ?? ''}
            // Addresses never contain spaces; pasted ones often end with one.
            onChange={(e) => onChange(e.target.value.trim())}
            onBlur={onBlur}
            placeholder={placeholder ?? 'name@example.com'}
            autoComplete={autoComplete as string}
            className={cn('kwf-input', error && 'kwf-input-error')}
          />
        )}
      </FieldWrapper>
    );
  }
);

export default EmailField;
