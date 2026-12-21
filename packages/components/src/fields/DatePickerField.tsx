import { forwardRef, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { dateBounds, formatDatePattern, useEditable, useLocale, useT, usePortalContainer } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { blurOutsidePopup } from '../internal/popoverBlur';
import { Calendar } from '../internal/Calendar';
import { CalendarIcon, CloseIcon } from '../internal/icons';

/**
 * DatePickerField — a calendar date, stored as `YYYY-MM-DD`.
 *
 * - Dates are local calendar dates end to end. Picking the 15th used to save
 *   the 14th anywhere east of UTC (India included), and a stored date showed
 *   a day early anywhere west of it.
 * - `minDate` / `maxDate` (a date or `'today'`), `disablePast` and
 *   `disableFuture` grey out days in the calendar *and* are validated (the
 *   descriptor's implied rules) — the designer offered all four and nothing
 *   read them.
 * - `dateFormat` sets the display pattern (`DD/MM/YYYY`, `DD-MMM-YYYY`, …);
 *   the stored value is always `YYYY-MM-DD`.
 * - A chosen date can be cleared, as the date-time and range pickers' can:
 *   an optional date, once set, could not be emptied again.
 */
export const DatePickerField = /* @__PURE__ */ forwardRef<HTMLButtonElement, FieldComponentProps<string>>(
  function DatePickerField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const [open, setOpen] = useState(false);
    const locale = useLocale();
    const t = useT();
    const portalContainer = usePortalContainer();
    const props = field.props || {};
    const { canEdit, editableProps } = useEditable({ disabled, readOnly });
    const { min, max } = dateBounds(props as Record<string, unknown>);
    const shown = formatDatePattern(value, props.dateFormat as string | undefined, locale);

    const trigger = useRef<HTMLButtonElement | null>(null);
    const setTrigger = (node: HTMLButtonElement | null) => {
      trigger.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    };

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => (
          <Popover.Root open={open} onOpenChange={(next) => setOpen(canEdit ? next : false)}>
            <div className="kwf-date-input-wrapper">
              <Popover.Trigger asChild>
                <button
                  ref={setTrigger}
                  type="button"
                  // A combobox, which takes aria-required and aria-readonly: as a
                  // plain button those were not allowed (axe aria-allowed-attr).
                  role="combobox"
                  id={a11y.inputId}
                  disabled={disabled}
                  onBlur={blurOutsidePopup(onBlur)}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  aria-invalid={a11y.inputProps['aria-invalid']}
                  aria-required={a11y.inputProps['aria-required']}
                  aria-errormessage={a11y.inputProps['aria-errormessage']}
                  // Named by the label and the value shown: a <label for> alone
                  // replaced the button's own text, so a screen reader said "Due"
                  // and never the date chosen.
                  aria-labelledby={`${a11y.labelId} ${a11y.inputId}-value`}
                  aria-describedby={a11y.inputProps['aria-describedby']}
                  {...editableProps}
                  className={cn(
                    'kwf-input kwf-date-trigger flex items-center justify-between gap-2 text-start',
                    error && 'kwf-input-error',
                    !shown && 'text-kwf-text-secondary',
                    disabled && 'cursor-not-allowed opacity-50'
                  )}
                >
                  <span id={`${a11y.inputId}-value`} className="kwf-date-value min-w-0 flex-1 truncate">
                    {shown || (props.placeholder as string | undefined) || t('ui.selectDate', 'Select date…')}
                  </span>
                  <CalendarIcon className="w-4 h-4 shrink-0 text-kwf-text-secondary" />
                </button>
              </Popover.Trigger>
              {shown && canEdit ? (
                <button
                  type="button"
                  className="kwf-date-clear"
                  aria-label={t('ui.clear', 'Clear')}
                  onClick={() => {
                    onChange('');
                    // The button goes with the value; focus stays on the field.
                    trigger.current?.focus();
                  }}
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>
            <Popover.Portal container={portalContainer}>
              <Popover.Content
                role="dialog"
                aria-label={typeof props.label === 'string' ? props.label : t('ui.selectDate', 'Select date')}
                className="bg-kwf-background border border-kwf-border rounded-lg shadow-kwf-lg p-3 z-50"
                sideOffset={4}
                // Focus goes to the selected (or today's) day, not the first button.
                onOpenAutoFocus={(e) => e.preventDefault()}
              >
                <Calendar
                  value={value}
                  min={min}
                  max={max}
                  autoFocus
                  onSelect={(date) => {
                    onChange(date);
                    setOpen(false);
                  }}
                />
                <Popover.Arrow className="fill-kwf-background" />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
      </FieldWrapper>
    );
  }
);

export default DatePickerField;
