import { forwardRef, useState } from 'react';
import * as Select from '@radix-ui/react-select';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import {
  keyForValue,
  optionKey,
  useEditable,
  useRemoteOptions,
  useT,
  valueForKey,
  type RemoteOptionsMapping,
  usePortalContainer,
  useTextDirection,
} from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { blurOutsidePopup } from '../internal/popoverBlur';
import { ChevronDownIcon, ChevronUpIcon } from '../internal/icons';
import { useRadixNonce } from '../internal/styleNonce';

/**
 * SelectField — a single-choice dropdown (Radix Select).
 *
 * Option values keep their type: Radix needs string item values, so items
 * are keyed by position and the option's own value is emitted. Stringifying
 * them turned `{ value: 1 }` into `"1"` on submit and broke conditions
 * comparing against the number.
 */
export const SelectField = /* @__PURE__ */ forwardRef<HTMLButtonElement, FieldComponentProps<unknown>>(
  function SelectField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const { placeholder, options, optionsUrl, optionsMapping } = field.props || {};
    const remote = useRemoteOptions(options, optionsUrl, optionsMapping as RemoteOptionsMapping);
    const { canEdit, editableProps } = useEditable({ disabled, readOnly });
    const dir = useTextDirection();
    const [open, setOpen] = useState(false);
    const t = useT();
    const portalContainer = usePortalContainer();
    const nonce = useRadixNonce();

    const selectedKey = keyForValue(remote.options, value);
    const emptyText = remote.loading
      ? t('ui.loadingOptions', 'Loading options…')
      : remote.error
        ? t('ui.optionsFailed', 'Could not load options')
        : (typeof placeholder === 'string' ? placeholder : undefined) ?? t('common.selectOption', 'Select an option');

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => (
          <Select.Root
            dir={dir}
            value={selectedKey}
            onValueChange={(key) => {
              if (canEdit) onChange(valueForKey(remote.options, key));
            }}
            open={open}
            // Read-only shows the value but never opens the list.
            onOpenChange={(next) => setOpen(canEdit ? next : false)}
            disabled={disabled}
            name={a11y.inputProps.name}
            required={a11y.inputProps.required}
          >
            <Select.Trigger
              ref={ref}
              id={a11y.inputId}
              onBlur={blurOutsidePopup(onBlur)}
              aria-invalid={a11y.inputProps['aria-invalid']}
              aria-required={a11y.inputProps['aria-required']}
              aria-errormessage={a11y.inputProps['aria-errormessage']}
              aria-describedby={a11y.inputProps['aria-describedby']}
              aria-busy={remote.loading || undefined}
              {...editableProps}
              className={cn(
                'kwf-input kwf-select-trigger flex items-center justify-between gap-2',
                error && 'kwf-input-error',
                disabled && 'cursor-not-allowed opacity-50'
              )}
            >
              <span className="min-w-0 flex-1 truncate text-start">
                <Select.Value placeholder={emptyText} />
              </span>
              <Select.Icon>
                <ChevronDownIcon className="w-4 h-4 text-kwf-text-secondary" />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal container={portalContainer}>
              <Select.Content
                className="bg-kwf-background border border-kwf-border rounded-kwf shadow-kwf-lg overflow-hidden z-50 max-h-[var(--radix-select-content-available-height)]"
                position="popper"
                sideOffset={4}
              >
                <Select.ScrollUpButton className="flex items-center justify-center h-6 bg-kwf-background cursor-default">
                  <ChevronUpIcon className="w-4 h-4" />
                </Select.ScrollUpButton>
                <Select.Viewport className="p-1" nonce={nonce}>
                  {remote.options.map((option, index) => (
                    <Select.Item
                      key={optionKey(index)}
                      value={optionKey(index)}
                      disabled={option.disabled}
                      className={cn(
                        'relative flex items-center px-8 py-2 text-sm text-kwf-text rounded cursor-pointer outline-none',
                        'data-[highlighted]:bg-kwf-primary-solid data-[highlighted]:text-kwf-on-primary',
                        'data-[disabled]:text-kwf-text-disabled data-[disabled]:pointer-events-none'
                      )}
                    >
                      <Select.ItemText>{option.label}</Select.ItemText>
                      <Select.ItemIndicator className="absolute start-2 inline-flex items-center">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </Select.ItemIndicator>
                    </Select.Item>
                  ))}
                </Select.Viewport>
                <Select.ScrollDownButton className="flex items-center justify-center h-6 bg-kwf-background cursor-default">
                  <ChevronDownIcon className="w-4 h-4" />
                </Select.ScrollDownButton>
              </Select.Content>
            </Select.Portal>
          </Select.Root>
        )}
      </FieldWrapper>
    );
  }
);

export default SelectField;
