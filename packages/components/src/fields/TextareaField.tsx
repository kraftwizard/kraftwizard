import { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

/**
 * TextareaField — multi-line text input, with an optional character counter
 * (`showCounter`), which the designer offered and nothing drew.
 */
export const TextareaField = /* @__PURE__ */ forwardRef<HTMLTextAreaElement, FieldComponentProps<string, 'textarea'>>(
  function TextareaField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { placeholder, maxLength, minLength, rows = 4, showCounter, resize = 'vertical' } = field.props || {};
    // `resize` was declared and ignored: every textarea resized vertically.
    const resizeClass = { none: 'resize-none', vertical: 'resize-y', horizontal: 'resize-x', both: 'resize' }[resize as string] ?? 'resize-y';
    const length = (value ?? '').length;

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => (
          <>
            <textarea
              ref={ref}
              {...a11y.inputProps}
              value={value ?? ''}
              onChange={(e) => onChange(e.target.value)}
              onBlur={onBlur}
              placeholder={placeholder}
              maxLength={maxLength}
              minLength={minLength}
              rows={rows}
              className={cn('kwf-input kwf-textarea', resizeClass, error && 'kwf-input-error')}
            />
            {showCounter ? (
              // Spoken only near the limit: as a live region it read out
              // the count on every keystroke.
              <p
                className="kwf-char-counter"
                aria-live={maxLength && Number(maxLength) - length <= Math.max(10, Number(maxLength) / 10) ? 'polite' : 'off'}
              >
                {maxLength ? `${length} / ${maxLength}` : length}
              </p>
            ) : null}
          </>
        )}
      </FieldWrapper>
    );
  }
);

export default TextareaField;
