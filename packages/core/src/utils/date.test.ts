import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  addDays,
  dateBounds,
  formatDatePattern,
  formatLocalDate,
  formatLocalDateTime,
  parseLocalDate,
  parseLocalDateTime,
  todayLocal,
} from './date';

/**
 * Calendar dates must not move with the time zone. These run under the
 * process time zone; `npm run test:tz` repeats them in India (UTC+5:30) and
 * New York (UTC−5), where `toISOString()` and `new Date('YYYY-MM-DD')` put
 * dates a day off in opposite directions.
 */
afterEach(() => vi.useRealTimers());

describe('local calendar dates', () => {
  it('round-trips a date without shifting it', () => {
    const d = parseLocalDate('2026-01-15')!;
    expect(d.getDate()).toBe(15);
    expect(formatLocalDate(d)).toBe('2026-01-15');
  });

  it('formats a picked day as that day', () => {
    // What the picker does when the 15th is clicked.
    expect(formatLocalDate(new Date(2026, 0, 15))).toBe('2026-01-15');
  });

  it('rejects impossible dates instead of rolling them over', () => {
    expect(parseLocalDate('2026-02-31')).toBeNull();
    expect(parseLocalDate('not a date')).toBeNull();
  });

  it('adds days across a month end', () => {
    expect(addDays('2026-01-30', 3)).toBe('2026-02-02');
  });

  it("gives today's local date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 1, 0, 30)); // 00:30 local
    expect(todayLocal()).toBe('2026-06-01');
  });
});

describe('local date-times', () => {
  it('reads and writes wall-clock time', () => {
    const d = parseLocalDateTime('2026-01-15T02:00')!;
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([15, 2, 0]);
    expect(formatLocalDateTime(d)).toBe('2026-01-15T02:00');
  });

  it('still reads zoned values written by older versions', () => {
    const d = parseLocalDateTime('2026-01-15T10:00:00.000Z')!;
    expect(d.getTime()).toBe(Date.UTC(2026, 0, 15, 10, 0));
  });
});

describe('bounds and display', () => {
  it('combines explicit bounds with "no past" / "no future"', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 10, 12));
    expect(dateBounds({ disablePast: true })).toEqual({ min: '2026-06-10', max: undefined });
    expect(dateBounds({ minDate: '2026-07-01', disablePast: true }).min).toBe('2026-07-01');
    expect(dateBounds({ maxDate: 'today' }).max).toBe('2026-06-10');
  });

  it('formats with a display pattern', () => {
    expect(formatDatePattern('2026-01-05', 'DD/MM/YYYY')).toBe('05/01/2026');
    expect(formatDatePattern('2026-01-05', 'DD-MMM-YYYY', 'en-US')).toBe('05-Jan-2026');
  });
});
