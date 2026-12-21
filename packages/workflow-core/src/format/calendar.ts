/**
 * Business calendars: working days and hours, and days off, so
 * delays and timeouts can count working time. A 2-working-day timeout
 * started on Friday at 15:00 runs out on Tuesday at 15:00.
 */
import { isTimeZone, wallAt, zonedTime } from './cron';
import type { BusinessCalendar } from './types';

/** The units a delay or timeout can count in: plain time, or working time. */
export type TimeUnit = 'minutes' | 'hours' | 'days' | 'workingHours' | 'workingDays';

const PLAIN_MS: Record<string, number> = { minutes: 60_000, hours: 3_600_000, days: 86_400_000 };
const DAY = 86_400_000;
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const minutes = (hhmm: string) => {
  const m = HHMM.exec(hhmm)!;
  return Number(m[1]) * 60 + Number(m[2]);
};

/** Whether a unit counts working time. */
export const isWorkingUnit = (unit: unknown): unit is 'workingHours' | 'workingDays' => unit === 'workingHours' || unit === 'workingDays';

/** What's wrong with a calendar, for `validate()`; empty when it's fine. */
export function calendarProblems(cal: unknown): string[] {
  if (typeof cal === 'string') return cal.trim() ? [] : ['A calendar name can’t be empty'];
  if (!isObject(cal)) return ['A calendar is an object with days, hours and holidays, or the name of one your app keeps'];
  const out: string[] = [];
  if (cal.timezone !== undefined && (typeof cal.timezone !== 'string' || !isTimeZone(cal.timezone))) out.push(`“${String(cal.timezone)}” isn’t a time zone`);
  if (cal.days !== undefined && !(Array.isArray(cal.days) && cal.days.length && cal.days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7))) out.push('Working days are a list of 1 (Monday) to 7 (Sunday), with at least one');
  if (cal.hours !== undefined) {
    const h = cal.hours;
    if (!isObject(h) || typeof h.start !== 'string' || typeof h.end !== 'string' || !HHMM.test(h.start) || !HHMM.test(h.end)) out.push('Working hours are a start and an end, like 09:00 and 17:00');
    else if (minutes(h.start) >= minutes(h.end)) out.push('Working hours end after they start');
  }
  if (cal.holidays !== undefined && !(Array.isArray(cal.holidays) && cal.holidays.every((d) => typeof d === 'string' && DATE.test(d)))) out.push('Holidays are dates like 2026-12-25');
  return out;
}

/**
 * `from` plus `amount` of `unit`. Working hours count only the calendar's
 * working hours on its working days, skipping holidays; a working day is
 * one day's working hours. Without a calendar, Monday to Friday, 09:00 to
 * 17:00, in `timeZone`.
 */
export function addTime(from: Date, amount: number, unit: TimeUnit | string, calendar: BusinessCalendar | undefined, timeZone = 'UTC'): Date {
  if (!isWorkingUnit(unit)) return new Date(from.getTime() + amount * (PLAIN_MS[unit] ?? PLAIN_MS.minutes));
  const cal = calendar ?? {};
  const tz = cal.timezone && isTimeZone(cal.timezone) ? cal.timezone : isTimeZone(timeZone) ? timeZone : 'UTC';
  const days = new Set(cal.days?.length ? cal.days : [1, 2, 3, 4, 5]);
  const holidays = new Set(cal.holidays ?? []);
  const open = minutes(cal.hours?.start ?? '09:00') * 60_000;
  const close = minutes(cal.hours?.end ?? '17:00') * 60_000;
  let left = Math.max(0, amount) * (unit === 'workingDays' ? close - open : 3_600_000);
  let wall = wallAt(from.getTime(), tz);
  // Ten years of days at most, so a calendar with no working time can't loop for ever.
  for (let i = 0; i < 3660; i++) {
    const day = Math.floor(wall / DAY) * DAY;
    const weekday = ((new Date(day).getUTCDay() + 6) % 7) + 1;
    if (days.has(weekday) && !holidays.has(new Date(day).toISOString().slice(0, 10))) {
      const start = Math.max(wall, day + open);
      const room = day + close - start;
      if (room > 0) {
        if (left <= room) return new Date(zonedTime(start + left, tz));
        left -= room;
      }
    }
    wall = day + DAY;
  }
  throw new Error('The calendar has no working time');
}
