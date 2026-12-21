import { localeUses24Hour } from '../internal/clock';
import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import {
  dateBounds,
  formatLocalDate,
  formatLocalDateTime,
  parseLocalDateTime,
  useEditable,
  useLocale,
  useT, usePortalContainer } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { blurOutsidePopup } from '../internal/popoverBlur';
import { Calendar } from '../internal/Calendar';
import { CalendarIcon, CloseIcon } from '../internal/icons';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * DateTimeField — a date and a time, stored as local wall-clock
 * `YYYY-MM-DDTHH:mm` (the shape `<input type="datetime-local">` uses).
 *
 * It used to store a UTC instant while reading the date part in UTC and the
 * time part in local time, so in India editing only the time of 15 Jan 02:00
 * saved 14 Jan 03:00. Both parts are now local. Zoned values written by
 * earlier versions (`…Z`) are still read, converted to local time.
 *
 * Date bounds follow the date picker (`minDate`, `maxDate`, `disablePast`,
 * `disableFuture`); `minTime`/`maxTime` bound the time; `timeFormat` is
 * `'12h'` or `'24h'`.
 */
export function DateTimeField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
}: FieldComponentProps<string, 'datetime'>) {
  const [open, setOpen] = useState(false);
  // The time as typed, while a part of it is blank: the browser reports `''`
  // then, which was saved as 00:00 and reset every part mid-edit.
  const [timeDraft, setTimeDraft] = useState<string | null>(null);
  const locale = useLocale();
  const t = useT();
  const portalContainer = usePortalContainer();
  const props = field.props ?? {};
  const { placeholder, minTime, maxTime, timeFormat, showSeconds = false } = props;
  const { canEdit, editableProps } = useEditable({ disabled, readOnly });
  const { min, max } = dateBounds(props as Record<string, unknown>);

  const current = parseLocalDateTime(value);
  const datePart = current ? formatLocalDate(current) : '';
  const timePart = current
    ? `${pad(current.getHours())}:${pad(current.getMinutes())}${showSeconds ? `:${pad(current.getSeconds())}` : ''}`
    : '';

  const emit = (date: string, time: string) => {
    if (!date) return onChange('');
    const [h = '00', m = '00', s] = (time || '00:00').split(':');
    onChange(`${date}T${h.padStart(2, '0')}:${m.padStart(2, '0')}${showSeconds && s ? `:${s.padStart(2, '0')}` : ''}`);
  };

  let shown = '';
  if (current) {
    try {
      shown = new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: showSeconds ? 'medium' : 'short',
        // The designer's clock, or the form's language's, as a Time field's.
        hour12: timeFormat === '12h' ? true : timeFormat === '24h' ? false : !localeUses24Hour(locale),
      }).format(current);
    } catch {
      shown = formatLocalDateTime(current, Boolean(showSeconds)).replace('T', ' ');
    }
  }

  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="kwf-datetime-field">
      {(a11y) => (
        <Popover.Root open={open} onOpenChange={(next) => setOpen(canEdit ? next : false)}>
          <div className="kwf-datetime-input-wrapper">
            <Popover.Trigger asChild>
              <button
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
                className={cn('kwf-datetime-trigger', disabled && 'kwf-disabled', error && 'kwf-error')}
              >
                <span id={`${a11y.inputId}-value`} className={cn('kwf-datetime-value', !shown && 'kwf-value-placeholder')}>
                  {shown || (placeholder as string | undefined) || t('ui.selectDateTime', 'Select date and time…')}
                </span>
                <CalendarIcon className="kwf-datetime-icon w-4 h-4 shrink-0 text-kwf-text-secondary" />
              </button>
            </Popover.Trigger>
            {shown && canEdit ? (
              <button
                type="button"
                className="kwf-datetime-clear"
                onClick={() => onChange('')}
                aria-label={t('ui.clear', 'Clear')}
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>
          <Popover.Portal container={portalContainer}>
            <Popover.Content
              role="dialog"
              aria-label={typeof props.label === 'string' ? props.label : t('ui.selectDateTime', 'Select date and time')}
              className="bg-kwf-background border border-kwf-border rounded-lg shadow-kwf-lg p-3 z-50"
              sideOffset={4}
              onOpenAutoFocus={(e) => e.preventDefault()}
            >
              <Calendar value={datePart} min={min} max={max} autoFocus onSelect={(date) => emit(date, timePart)} />
              <div className="mt-3 flex items-end gap-3">
                <label className="kwf-time-part flex-1">
                  <span className="kwf-time-part-label">{t('fields.time', 'Time')}</span>
                  <input
                    type="time"
                    className="kwf-input"
                    value={timeDraft ?? timePart}
                    min={minTime as string | undefined}
                    max={maxTime as string | undefined}
                    step={showSeconds ? 1 : 60}
                    disabled={!datePart}
                    onChange={(e) => {
                      const time = e.target.value;
                      setTimeDraft(time === '' ? '' : null);
                      if (time) emit(datePart, time);
                    }}
                    onBlur={() => setTimeDraft(null)}
                  />
                </label>
                <button
                  type="button"
                  className="kwf-button kwf-button-secondary text-xs px-2 py-1"
                  onClick={() => onChange(formatLocalDateTime(new Date(), Boolean(showSeconds)))}
                >
                  {t('ui.now', 'Now')}
                </button>
                <Popover.Close className="kwf-button kwf-button-primary text-xs px-3 py-1">OK</Popover.Close>
              </div>
              <Popover.Arrow className="fill-kwf-background" />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </FieldWrapper>
  );
}

export default DateTimeField;
