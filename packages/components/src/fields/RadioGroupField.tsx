import { forwardRef } from 'react';
import * as RadioGroup from '@radix-ui/react-radio-group';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import {
  keyForValue,
  optionKey,
  useEditable,
  useRemoteOptions,
  valueForKey,
  type RemoteOptionsMapping,
  useTextDirection,
} from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';

/**
 * RadioGroupField — a single choice from visible options (Radix RadioGroup).
 *
 * Option values keep their type (items are keyed by position; see
 * `SelectField`). Read-only is enforced here: browsers ignore `readonly` on
 * radios, so a "read only" choice could be changed with a click.
 */
export const RadioGroupField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<unknown>>(
  function RadioGroupField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { options, optionsUrl, optionsMapping, layout = 'vertical' } = field.props || {};
    const { options: resolved } = useRemoteOptions(options, optionsUrl, optionsMapping as RemoteOptionsMapping);
    const { canEdit, editableProps } = useEditable({ disabled, readOnly });
    const dir = useTextDirection();

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} asGroup>
        {(a11y) => (
          <RadioGroup.Root
            dir={dir}
            ref={ref}
            value={keyForValue(resolved, value)}
            onValueChange={(key) => {
              if (canEdit) onChange(valueForKey(resolved, key));
            }}
            onBlur={onBlur}
            disabled={disabled}
            name={a11y.inputProps.name}
            required={a11y.inputProps.required}
            aria-labelledby={a11y.labelId}
            aria-invalid={a11y.inputProps['aria-invalid']}
            aria-errormessage={a11y.inputProps['aria-errormessage']}
            aria-describedby={a11y.inputProps['aria-describedby']}
            {...editableProps}
            orientation={layout === 'horizontal' ? 'horizontal' : 'vertical'}
            className={cn('flex gap-2', layout === 'horizontal' ? 'flex-row flex-wrap gap-x-5' : 'flex-col')}
          >
            {resolved.map((option, index) => {
              const itemId = `${a11y.inputId}-${index}`;
              const off = disabled || option.disabled;
              return (
                <div key={optionKey(index)} className="flex items-center gap-2">
                  <RadioGroup.Item
                    id={itemId}
                    value={optionKey(index)}
                    disabled={option.disabled}
                    className={cn(
                      'w-5 h-5 shrink-0 rounded-full border border-kwf-control-border bg-kwf-background transition-colors',
                      'hover:border-kwf-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-kwf-primary',
                      'data-[state=checked]:border-kwf-primary-solid',
                      off && 'opacity-50 cursor-not-allowed',
                      error && 'border-kwf-error'
                    )}
                  >
                    <RadioGroup.Indicator className="flex items-center justify-center w-full h-full relative after:content-[''] after:block after:w-2.5 after:h-2.5 after:rounded-full after:bg-kwf-primary-solid" />
                  </RadioGroup.Item>
                  <label
                    htmlFor={itemId}
                    className={cn('text-sm text-kwf-text select-none', off ? 'opacity-50 cursor-not-allowed' : canEdit && 'cursor-pointer')}
                  >
                    {option.label}
                    {option.description ? (
                      <span className="block text-xs text-kwf-text-secondary">{option.description}</span>
                    ) : null}
                  </label>
                </div>
              );
            })}
          </RadioGroup.Root>
        )}
      </FieldWrapper>
    );
  }
);

export default RadioGroupField;
