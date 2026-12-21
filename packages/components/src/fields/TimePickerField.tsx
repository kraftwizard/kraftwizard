import { localeUses24Hour } from '../internal/clock';
import { forwardRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useEditable, useLocale, useT, usePortalContainer } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { blurOutsidePopup } from '../internal/popoverBlur';
import { ClockIcon } from '../internal/icons';

const pad = (n: number) => String(n).padStart(2, '0');

/** `HH:mm` → hours and minutes, or null. */
export function parseTime(value: unknown): { h: number; m: number } | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h < 24 && m < 60 ? { h, m } : null;
}

/** A stored `HH:mm` shown in the form's locale, 12- or 24-hour. */
export function formatTime(value: unknown, locale: string, use24Hour: boolean): string {
  const time = parseTime(value);
  if (!time) return '';
  try {
    return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: !use24Hour }).format(
      new Date(2000, 0, 1, time.h, time.m)
    );
  } catch {
    return `${pad(time.h)}:${pad(time.m)}`;
  }
}

/**
 * TimePickerField — a time of day, stored as 24-hour `HH:mm`.
 *
 * Chosen with labelled hour / minute / AM-PM selects in a popover:
 * keyboard-, screen-reader- and touch-friendly, which the previous pair of
 * unlabelled scrolling button columns was not. `minuteStep` sets the minute
 * interval and `use24Hour` the clock; the designer used to write
 * `timeFormat` and `minuteStep`, and the component read neither.
 */
export const TimePickerField = /* @__PURE__ */ forwardRef<HTMLButtonElement, FieldComponentProps<string>>(
  function TimePickerField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    const [open, setOpen] = useState(false);
    const locale = useLocale();
    const t = useT();
    const portalContainer = usePortalContainer();
    const props = field.props || {};
    // The designer's choice, or the form's language's clock: a Time showed
    // 9:30 AM beside a Date & Time showing 09:30 for the same hour.
    const use24Hour = typeof props.use24Hour === 'boolean' ? props.use24Hour : localeUses24Hour(locale);
    const step = Math.min(Math.max(Number(props.minuteStep) || 1, 1), 30);
    const { canEdit, editableProps } = useEditable({ disabled, readOnly });

    const stored = parseTime(value);
    // What the selects show before anything is chosen.
    const time = stored ?? { h: 9, m: 0 };
    const period = time.h >= 12 ? 'PM' : 'AM';
    const hour12 = time.h % 12 || 12;

    const emit = (h: number, m: number) => onChange(`${pad(h)}:${pad(m)}`);
    const setHour = (display: number) => {
      if (use24Hour) return emit(display, time.m);
      const h = (display % 12) + (period === 'PM' ? 12 : 0);
      emit(h, time.m);
    };
    const setPeriod = (p: string) => emit((time.h % 12) + (p === 'PM' ? 12 : 0), time.m);

    const minutes = Array.from({ length: Math.ceil(60 / step) }, (_, i) => i * step);
    // Keep an off-step stored minute selectable rather than silently changing it.
    if (!minutes.includes(time.m)) minutes.push(time.m), minutes.sort((a, b) => a - b);
    const hours = use24Hour ? Array.from({ length: 24 }, (_, i) => i) : Array.from({ length: 12 }, (_, i) => i + 1);
    const shown = formatTime(value, locale, use24Hour);

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => (
          <Popover.Root open={open} onOpenChange={(next) => setOpen(canEdit ? next : false)}>
            <Popover.Trigger asChild>
              <button
                ref={ref}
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
                  'kwf-input flex items-center justify-between gap-2 text-start',
                  error && 'kwf-input-error',
                  !shown && 'text-kwf-text-secondary',
                  disabled && 'cursor-not-allowed opacity-50'
                )}
              >
                <span id={`${a11y.inputId}-value`} className="min-w-0 flex-1 truncate">
                  {shown || (props.placeholder as string | undefined) || t('ui.selectTime', 'Select time…')}
                </span>
                <ClockIcon className="w-4 h-4 shrink-0 text-kwf-text-secondary" />
              </button>
            </Popover.Trigger>
            <Popover.Portal container={portalContainer}>
              <Popover.Content
                role="dialog"
                aria-label={typeof props.label === 'string' ? props.label : t('ui.selectTime', 'Select time')}
                className="bg-kwf-background border border-kwf-border rounded-lg shadow-kwf-lg p-3 z-50"
                sideOffset={4}
              >
                <div className="flex items-end gap-2">
                  <label className="kwf-time-part">
                    <span className="kwf-time-part-label">{t('dateTime.hour', 'Hour')}</span>
                    <select className="kwf-input" value={use24Hour ? time.h : hour12} onChange={(e) => setHour(Number(e.target.value))}>
                      {hours.map((h) => (
                        <option key={h} value={h}>
                          {use24Hour ? pad(h) : h}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="pb-2 text-kwf-text-secondary" aria-hidden="true">:</span>
                  <label className="kwf-time-part">
                    <span className="kwf-time-part-label">{t('dateTime.minute', 'Minute')}</span>
                    <select className="kwf-input" value={time.m} onChange={(e) => emit(time.h, Number(e.target.value))}>
                      {minutes.map((m) => (
                        <option key={m} value={m}>
                          {pad(m)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!use24Hour ? (
                    <label className="kwf-time-part">
                      <span className="kwf-time-part-label">AM/PM</span>
                      <select className="kwf-input" value={period} onChange={(e) => setPeriod(e.target.value)}>
                        <option value="AM">{t('dateTime.am', 'AM')}</option>
                        <option value="PM">{t('dateTime.pm', 'PM')}</option>
                      </select>
                    </label>
                  ) : null}
                </div>
                <div className="flex justify-between mt-3">
                  <button type="button" className="kwf-button kwf-button-secondary text-xs px-2 py-1" onClick={() => onChange('')}>
                    {t('ui.clear', 'Clear')}
                  </button>
                  {/* OK confirms the time on show. With no value the selects
                      showed 9:00 but OK only closed the popup, and picking
                      9 again changed nothing: users confirmed 9:00 AM and
                      submitted an empty field. */}
                  <Popover.Close
                    className="kwf-button kwf-button-primary text-xs px-3 py-1"
                    onClick={() => {
                      if (!stored) emit(time.h, time.m);
                    }}
                  >
                    OK
                  </Popover.Close>
                </div>
                <Popover.Arrow className="fill-kwf-background" />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
      </FieldWrapper>
    );
  }
);

export default TimePickerField;
