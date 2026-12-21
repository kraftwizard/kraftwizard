import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import {
  addDays,
  dateBounds,
  formatDatePattern,
  formatLocalDate,
  todayLocal,
  useEditable,
  useLocale,
  useT, usePortalContainer } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { blurOutsidePopup } from '../internal/popoverBlur';
import { Calendar } from '../internal/Calendar';
import { CalendarIcon, CloseIcon } from '../internal/icons';

export interface DateRangeValue {
  start: string;
  end: string;
}

interface Preset {
  label: string;
  range: () => DateRangeValue;
}

/** Built-in presets, computed from local calendar dates. */
function defaultPresets(t: (k: string, f: string) => string): Preset[] {
  const today = () => todayLocal();
  const monthBounds = (offset: number) => {
    const now = new Date();
    return {
      start: formatLocalDate(new Date(now.getFullYear(), now.getMonth() + offset, 1)),
      end: formatLocalDate(new Date(now.getFullYear(), now.getMonth() + offset + 1, 0)),
    };
  };
  return [
    { label: t('dateTime.today', 'Today'), range: () => ({ start: today(), end: today() }) },
    { label: t('dateTime.last7Days', 'Last 7 days'), range: () => ({ start: addDays(today(), -6), end: today() }) },
    { label: t('dateTime.last30Days', 'Last 30 days'), range: () => ({ start: addDays(today(), -29), end: today() }) },
    { label: t('dateTime.thisMonth', 'This month'), range: () => monthBounds(0) },
    { label: t('dateTime.lastMonth', 'Last month'), range: () => monthBounds(-1) },
  ];
}

/**
 * `range` kept within `min` and `max` (`YYYY-MM-DD`, either optional), or
 * `null` when nothing of it is left: a preset of the last 7 days on a field
 * that disables past dates is just today, and on one that starts next year
 * it is not offered.
 */
function clampRange(range: DateRangeValue, min?: string, max?: string): DateRangeValue | null {
  const start = min && range.start < min ? min : range.start;
  const end = max && range.end > max ? max : range.end;
  return start <= end ? { start, end } : null;
}

/**
 * DateRangeField — a start and end date, `{ start, end }` as `YYYY-MM-DD`.
 *
 * Pick the start then the end on the calendar, or a preset. Presets used to
 * be computed with `toISOString()`, so "Today" could be yesterday east of
 * UTC; they now use local dates. Bounds follow the date picker (`minDate`,
 * `maxDate`, `disablePast`, `disableFuture`), and schema presets are
 * declarative: `{ label, days }`.
 */
export function DateRangeField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
}: FieldComponentProps<DateRangeValue, 'dateRange'>) {
  const [open, setOpen] = useState(false);
  const locale = useLocale();
  const t = useT();
  const portalContainer = usePortalContainer();
  const props = field.props ?? {};
  const { canEdit, editableProps } = useEditable({ disabled, readOnly });
  const { min, max } = dateBounds(props as Record<string, unknown>);

  const range = {
    start: (value as DateRangeValue | null)?.start || '',
    end: (value as DateRangeValue | null)?.end || '',
  };
  // The start of a range being picked, held here until the end is chosen.
  // It was stored at once as `{ start, end: '' }`, which closing the popup
  // kept and `required` accepted, so forms submitted half-open ranges.
  const [pendingStart, setPendingStart] = useState<string | null>(null);

  const specs = props.presets as Array<{ label: string; days: number }> | undefined;
  const presets: Preset[] = specs?.length
    ? specs.map((p) => ({
        label: p.label,
        range: () => ({ start: addDays(todayLocal(), -Math.max(0, Number(p.days) - 1)), end: todayLocal() }),
      }))
    : defaultPresets(t);

  const pick = (date: string) => {
    if (pendingStart === null || date < pendingStart) {
      setPendingStart(date);
    } else {
      onChange({ start: pendingStart, end: date });
      setPendingStart(null);
      setOpen(false);
    }
  };

  const fmt = (d: string) => formatDatePattern(d, props.dateFormat as string | undefined, locale);
  const shown =
    range.start && range.end
      ? `${fmt(range.start)} – ${fmt(range.end)}`
      : range.start
        ? `${fmt(range.start)} – …`
        : '';

  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="kwf-daterange-field">
      {(a11y) => (
        <Popover.Root
          open={open}
          onOpenChange={(next) => {
            setOpen(canEdit ? next : false);
            if (!next) setPendingStart(null);
          }}
        >
          <div className="kwf-daterange-input-wrapper">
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
                className={cn('kwf-daterange-trigger', disabled && 'kwf-disabled', error && 'kwf-error')}
              >
                <span id={`${a11y.inputId}-value`} className={cn('kwf-daterange-value', !shown && 'kwf-value-placeholder')}>
                  {shown || (props.placeholder as string | undefined) || t('ui.selectDateRange', 'Select date range…')}
                </span>
                <CalendarIcon className="kwf-daterange-icon w-4 h-4 shrink-0 text-kwf-text-secondary" />
              </button>
            </Popover.Trigger>
            {shown && canEdit ? (
              <button
                type="button"
                className="kwf-daterange-clear"
                onClick={() => onChange({ start: '', end: '' })}
                aria-label={t('ui.clear', 'Clear')}
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>
          <Popover.Portal container={portalContainer}>
            <Popover.Content
              role="dialog"
              aria-label={typeof props.label === 'string' ? props.label : t('ui.selectDateRange', 'Select date range')}
              className="bg-kwf-background border border-kwf-border rounded-lg shadow-kwf-lg p-3 z-50 flex flex-col sm:flex-row gap-3"
              sideOffset={4}
              onOpenAutoFocus={(e) => e.preventDefault()}
            >
              <div className="kwf-daterange-presets" role="group" aria-label={t('dateTime.presets', 'Presets')}>
                {presets.map((preset) => {
                  const clamped = clampRange(preset.range(), min, max);
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      className="kwf-daterange-preset-btn"
                      disabled={!clamped}
                      onClick={() => {
                        if (!clamped) return;
                        onChange(clamped);
                        setPendingStart(null);
                        setOpen(false);
                      }}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <div>
                <p className="text-xs text-kwf-text-secondary mb-2" aria-live="polite">
                  {pendingStart ? t('ui.end', 'End') : t('ui.start', 'Start')}
                </p>
                <Calendar
                  value={pendingStart ?? range.start}
                  rangeStart={pendingStart ?? (range.start || null)}
                  rangeEnd={pendingStart ? null : range.end || null}
                  min={pendingStart && (!min || pendingStart > min) ? pendingStart : min}
                  max={max}
                  autoFocus
                  onSelect={pick}
                />
              </div>
              <Popover.Arrow className="fill-kwf-background" />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </FieldWrapper>
  );
}

export default DateRangeField;
