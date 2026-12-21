import { forwardRef } from 'react';
import * as Checkbox from '@radix-ui/react-checkbox';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useEditable } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

/**
 * CheckboxField — a single on/off choice (Radix Checkbox).
 *
 * Only a real `true` is on: a schema carrying the *string* "false" (the
 * designer used to save defaults as text) is truthy and rendered ticked.
 * Read-only is enforced here — browsers ignore `readonly` on checkboxes, so
 * a read-only consent box could be unticked.
 */
export const CheckboxField = /* @__PURE__ */ forwardRef<HTMLButtonElement, FieldComponentProps<boolean>>(
  function CheckboxField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { label, required } = field.props || {};
    const { canEdit, editableProps } = useEditable({ disabled, readOnly });

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} inlineLabel>
        {(a11y) => (
          <div className="flex items-start gap-2">
            <Checkbox.Root
              ref={ref}
              id={a11y.inputId}
              name={a11y.inputProps.name}
              checked={value === true}
              onCheckedChange={(checked) => {
                if (canEdit) onChange(checked === true);
              }}
              onBlur={onBlur}
              disabled={disabled}
              required={required}
              aria-invalid={a11y.inputProps['aria-invalid']}
              aria-required={a11y.inputProps['aria-required']}
              aria-errormessage={a11y.inputProps['aria-errormessage']}
              aria-describedby={a11y.inputProps['aria-describedby']}
              {...editableProps}
              className={cn(
                'mt-0.5 w-5 h-5 shrink-0 flex items-center justify-center border border-kwf-control-border rounded bg-kwf-background transition-colors',
                'hover:border-kwf-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-kwf-primary',
                'data-[state=checked]:bg-kwf-primary-solid data-[state=checked]:border-kwf-primary-solid',
                disabled && 'opacity-50 cursor-not-allowed',
                error && 'border-kwf-error'
              )}
            >
              <Checkbox.Indicator className="text-kwf-on-primary">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </Checkbox.Indicator>
            </Checkbox.Root>
            {label ? (
              <label
                {...a11y.labelProps}
                id={a11y.labelId}
                className={cn(
                  'text-sm text-kwf-text select-none',
                  disabled ? 'opacity-50 cursor-not-allowed' : canEdit && 'cursor-pointer',
                  required && 'kwf-label-required'
                )}
              >
                {label}
              </label>
            ) : null}
          </div>
        )}
      </FieldWrapper>
    );
  }
);

export default CheckboxField;
