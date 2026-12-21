import { forwardRef } from 'react';
import * as Switch from '@radix-ui/react-switch';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useEditable } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

/**
 * SwitchField — an on/off toggle (Radix Switch). Only a real `true` is on;
 * read-only is enforced here, as for `CheckboxField`.
 */
export const SwitchField = /* @__PURE__ */ forwardRef<HTMLButtonElement, FieldComponentProps<boolean>>(
  function SwitchField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { label, required } = field.props || {};
    const { canEdit, editableProps } = useEditable({ disabled, readOnly });

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} inlineLabel>
        {(a11y) => (
          <div className="flex items-center gap-3">
            <Switch.Root
              ref={ref}
              id={a11y.inputId}
              name={a11y.inputProps.name}
              checked={value === true}
              onCheckedChange={(checked) => {
                if (canEdit) onChange(checked);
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
                'w-11 h-6 shrink-0 bg-kwf-control-border rounded-full relative transition-colors',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-kwf-primary',
                'data-[state=checked]:bg-kwf-primary-solid',
                disabled && 'opacity-50 cursor-not-allowed',
                error && 'ring-1 ring-kwf-error'
              )}
            >
              <Switch.Thumb
                className={cn(
                  'block w-5 h-5 bg-kwf-background rounded-full shadow transition-transform',
                  'translate-x-0.5 data-[state=checked]:translate-x-[22px] data-[state=checked]:bg-kwf-on-primary'
                )}
              />
            </Switch.Root>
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

export default SwitchField;
