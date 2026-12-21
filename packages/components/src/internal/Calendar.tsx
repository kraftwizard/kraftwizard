import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { addDays, formatLocalDate, parseLocalDate, todayLocal, useLocale, useT, useTextDirection } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { ChevronRightIcon } from './icons';

export interface CalendarProps {
  /** Selected date, `YYYY-MM-DD`. */
  value?: string | null;
  onSelect: (date: string) => void;
  /** Earliest selectable date, `YYYY-MM-DD`. */
  min?: string;
  /** Latest selectable date, `YYYY-MM-DD`. */
  max?: string;
  /** Highlight a range (date range picker). */
  rangeStart?: string | null;
  rangeEnd?: string | null;
  /** Move focus into the grid on mount (when opened in a popover). */
  autoFocus?: boolean;
  /** Accessible name for the grid. */
  label?: string;
}

/**
 * The locale's first day of the week, 0 for Sunday: from the locale's own
 * week data where the browser has it (Saturday in Arabic, Sunday in Hebrew
 * and Brazilian Portuguese, which a list of regions got wrong), else Sunday
 * in the US and Monday elsewhere.
 */
function firstDayOfWeek(locale: string): number {
  try {
    const info = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    const firstDay = (info.getWeekInfo?.() ?? info.weekInfo)?.firstDay;
    if (typeof firstDay === 'number') return firstDay % 7;
  } catch {
    // An unknown locale: the guess below.
  }
  return /^en(-US)?$/i.test(locale) || /-(US|CA|MX|JP|IN)$/i.test(locale) ? 0 : 1;
}

/**
 * Column headings for the weekdays: two letters where those stay distinct
 * ("Su Mo Tu"), else the locale's narrow names, else its short ones. Cut to
 * two characters, every Arabic heading read "ال" and every Hebrew one "יו".
 */
function weekdayHeadings(days: Date[], short: Intl.DateTimeFormat, narrow: Intl.DateTimeFormat): string[] {
  const distinct = (names: string[]) => new Set(names).size === names.length;
  const shortNames = days.map((day) => short.format(day));
  const two = shortNames.map((name) => name.slice(0, 2));
  if (distinct(two) && two.every((name) => /^\p{L}{2}$/u.test(name))) return two;
  const narrowNames = days.map((day) => narrow.format(day));
  return distinct(narrowNames) ? narrowNames : shortNames;
}

/** Years offered without a bound: far enough back for any birth date, forward for expiry dates. */
const YEARS_BACK = 120;
const YEARS_AHEAD = 30;

/**
 * An accessible month calendar, shared by the date, date-time and date-range
 * pickers.
 *
 * The pickers each hand-rolled a grid of bare day buttons: no grid
 * semantics, no keyboard support beyond tabbing through 31 buttons, every
 * day announced as just "15", English month names whatever the form's
 * language, and — through `toISOString()` — the wrong day saved east of UTC.
 *
 * This follows the ARIA date-picker grid pattern: one tab stop (roving
 * tabindex), arrows move by day/week, Home/End to the week's ends, Page
 * Up/Down by month (Shift for year), Enter/Space to choose. Each day is
 * labelled with its full date in the form's locale; dates outside `min` /
 * `max` are disabled. All dates are local calendar dates.
 *
 * Month and year are also chosen from lists: reaching a birth date forty
 * years back took some 480 clicks on the month arrows.
 */
export function Calendar({ value, onSelect, min, max, rangeStart, rangeEnd, autoFocus, label }: CalendarProps) {
  const locale = useLocale();
  const t = useT();
  // The grid reads right to left in a right-to-left form, so the left arrow
  // is the next day there.
  const rtl = useTextDirection() === 'rtl';
  const today = todayLocal();
  const selected = value && parseLocalDate(value) ? value : null;

  const clamp = (d: string) => (min && d < min ? min : max && d > max ? max : d);
  const [focused, setFocused] = useState(() => clamp(selected ?? today));
  const view = parseLocalDate(focused) ?? new Date();
  const viewYear = view.getFullYear();
  const viewMonth = view.getMonth();

  // Clamped: a stored date outside `min` / `max` was the one tab stop and
  // disabled, so the grid could not be reached at all.
  useEffect(() => {
    if (selected) setFocused(clamp(selected));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const gridRef = useRef<HTMLTableElement>(null);
  const shouldFocus = useRef(Boolean(autoFocus));
  useEffect(() => {
    if (!shouldFocus.current) return;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focused}"]`)?.focus();
  }, [focused]);

  const start = firstDayOfWeek(locale);
  const fmt = useMemo(() => {
    const safe = (options: Intl.DateTimeFormatOptions) => {
      try {
        return new Intl.DateTimeFormat(locale, options);
      } catch {
        return new Intl.DateTimeFormat('en-US', options);
      }
    };
    return {
      heading: safe({ month: 'long', year: 'numeric' }),
      month: safe({ month: 'long' }),
      year: safe({ year: 'numeric' }),
      weekdayShort: safe({ weekday: 'short' }),
      weekdayNarrow: safe({ weekday: 'narrow' }),
      weekdayLong: safe({ weekday: 'long' }),
      full: safe({ weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
    };
  }, [locale]);

  // Weekday headers, starting from the locale's first day (2023-01-01 was a Sunday).
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + ((i + start) % 7)));
  const headings = weekdayHeadings(weekdays, fmt.weekdayShort, fmt.weekdayNarrow);

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const lead = (firstOfMonth.getDay() - start + 7) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: Array<string | null> = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => formatLocalDate(new Date(viewYear, viewMonth, i + 1))),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));

  const outOfBounds = (d: string) => Boolean((min && d < min) || (max && d > max));

  const shiftMonths = (months: number) => {
    const d = parseLocalDate(focused) ?? new Date();
    const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
    const day = Math.min(d.getDate(), new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate());
    setFocused(clamp(formatLocalDate(new Date(target.getFullYear(), target.getMonth(), day))));
  };

  // The lists cover the bounds, or a span around this year without them, and
  // always the month on show. Focus stays in the list that changed, so its
  // arrow keys keep working; the grid's own keys take focus back to the days.
  const thisYear = new Date().getFullYear();
  const firstYear = Math.min(min ? Number(min.slice(0, 4)) : thisYear - YEARS_BACK, viewYear);
  const lastYear = Math.max(max ? Number(max.slice(0, 4)) : thisYear + YEARS_AHEAD, viewYear);
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i);
  const monthOutOfBounds = (month: number) =>
    Boolean(
      (min && formatLocalDate(new Date(viewYear, month + 1, 0)) < min) ||
        (max && formatLocalDate(new Date(viewYear, month, 1)) > max)
    );
  const jumpTo = (year: number, month: number) => {
    const d = parseLocalDate(focused) ?? new Date();
    const day = Math.min(d.getDate(), new Date(year, month + 1, 0).getDate());
    shouldFocus.current = false;
    setFocused(clamp(formatLocalDate(new Date(year, month, day))));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const d = parseLocalDate(focused) ?? new Date();
    const dow = (d.getDay() - start + 7) % 7;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => setFocused(clamp(addDays(focused, rtl ? 1 : -1))),
      ArrowRight: () => setFocused(clamp(addDays(focused, rtl ? -1 : 1))),
      ArrowUp: () => setFocused(clamp(addDays(focused, -7))),
      ArrowDown: () => setFocused(clamp(addDays(focused, 7))),
      Home: () => setFocused(clamp(addDays(focused, -dow))),
      End: () => setFocused(clamp(addDays(focused, 6 - dow))),
      PageUp: () => shiftMonths(e.shiftKey ? -12 : -1),
      PageDown: () => shiftMonths(e.shiftKey ? 12 : 1),
    };
    if (moves[e.key]) {
      e.preventDefault();
      shouldFocus.current = true;
      moves[e.key]();
    } else if ((e.key === 'Enter' || e.key === ' ') && !outOfBounds(focused)) {
      e.preventDefault();
      onSelect(focused);
    }
  };

  const headingId = `${useId()}-heading`;
  const inRange = (d: string) => Boolean(rangeStart && rangeEnd && d > rangeStart && d < rangeEnd);

  return (
    <div className="kwf-calendar">
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          onClick={() => shiftMonths(-1)}
          className="kwf-calendar-nav"
          aria-label={t('ui.previousMonth', 'Previous month')}
        >
          <ChevronRightIcon className="w-4 h-4 rotate-180 rtl:rotate-0" />
        </button>
        <span className="flex items-center gap-1">
          <select
            className="kwf-calendar-select"
            aria-label={t('ui.month', 'Month')}
            value={viewMonth}
            onChange={(e) => jumpTo(viewYear, Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, month) => (
              <option key={month} value={month} disabled={monthOutOfBounds(month)}>
                {fmt.month.format(new Date(viewYear, month, 1))}
              </option>
            ))}
          </select>
          <select
            className="kwf-calendar-select"
            aria-label={t('ui.year', 'Year')}
            value={viewYear}
            onChange={(e) => jumpTo(Number(e.target.value), viewMonth)}
          >
            {years.map((year) => (
              <option key={year} value={year}>
                {fmt.year.format(new Date(year, 0, 1))}
              </option>
            ))}
          </select>
        </span>
        <span id={headingId} className="kwf-sr-only" aria-live="polite">
          {fmt.heading.format(firstOfMonth)}
        </span>
        <button
          type="button"
          onClick={() => shiftMonths(1)}
          className="kwf-calendar-nav"
          aria-label={t('ui.nextMonth', 'Next month')}
        >
          <ChevronRightIcon className="w-4 h-4 rtl:rotate-180" />
        </button>
      </div>
      <table ref={gridRef} role="grid" aria-labelledby={label ? undefined : headingId} aria-label={label} className="kwf-calendar-grid" onKeyDown={handleKeyDown}>
        <thead>
          <tr>
            {weekdays.map((d, i) => (
              <th key={d.getDay()} scope="col" abbr={fmt.weekdayLong.format(d)} className="kwf-calendar-weekday">
                {headings[i]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((d, i) =>
                d ? (
                  <td key={d} role="gridcell" aria-selected={d === selected || d === rangeStart || d === rangeEnd}>
                    <button
                      type="button"
                      data-date={d}
                      tabIndex={d === focused ? 0 : -1}
                      disabled={outOfBounds(d)}
                      aria-label={fmt.full.format(parseLocalDate(d)!)}
                      aria-current={d === today ? 'date' : undefined}
                      onClick={() => onSelect(d)}
                      onFocus={() => setFocused(d)}
                      className={cn(
                        'kwf-calendar-day',
                        (d === selected || d === rangeStart || d === rangeEnd) && 'kwf-selected',
                        inRange(d) && 'kwf-in-range',
                        d === today && 'kwf-today'
                      )}
                    >
                      {Number(d.slice(8))}
                    </button>
                  </td>
                ) : (
                  <td key={`e${i}`} role="gridcell" />
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Calendar;
