/**
 * Calendar dates and wall-clock times, without time zones.
 *
 * A form's date is a *calendar* date: "15 January" means the 15th wherever
 * the user is. JavaScript's `Date` is an instant, and its string conversions
 * mix UTC and local time:
 *
 * - `new Date('2026-01-15')` parses as **UTC** midnight, which is still the
 *   14th anywhere west of Greenwich — so a stored date displayed a day early
 *   in the Americas.
 * - `date.toISOString()` renders in **UTC**, so a date picked at local
 *   midnight became the previous day anywhere east of Greenwich — clicking
 *   the 15th saved the 14th in India.
 *
 * Every date component goes through these helpers instead, which only ever
 * use local calendar parts. Stored formats:
 *
 * - date: `YYYY-MM-DD`
 * - time: `HH:mm` (or `HH:mm:ss`)
 * - datetime: `YYYY-MM-DDTHH:mm` — local wall-clock time, the same shape an
 *   `<input type="datetime-local">` produces.
 */

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

/** `YYYY-MM-DD` → a local `Date` at midnight, or `null` if not a valid date. */
export function parseLocalDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const match = DATE_RE.exec(value.trim());
  if (match) {
    const [, y, m, d] = match.map(Number);
    const date = new Date(y, m - 1, d);
    // Reject overflow such as 2026-02-31, which `Date` rolls into March.
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
      ? date
      : null;
  }
  // Tolerate a full timestamp (older values), taking its local calendar day.
  const parsed = parseLocalDateTime(value);
  return parsed ? new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()) : null;
}

/** A `Date` → `YYYY-MM-DD` from its **local** calendar parts. */
export function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * A stored date-time → a local `Date`.
 *
 * Accepts the canonical `YYYY-MM-DDTHH:mm[:ss]` (local wall-clock), and also a
 * zoned ISO string (`…Z` / `…+05:30`) as older versions stored, which is
 * converted to the user's local time.
 */
export function parseLocalDateTime(value: unknown): Date | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const match = DATETIME_LOCAL_RE.exec(value.trim());
  if (match) {
    const [, y, mo, d, h, mi, s] = match;
    const date = new Date(+y, +mo - 1, +d, +h, +mi, s ? +s : 0);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

/** A `Date` → `YYYY-MM-DDTHH:mm` (or with `:ss`) in local wall-clock time. */
export function formatLocalDateTime(date: Date, withSeconds = false): string {
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return `${formatLocalDate(date)}T${withSeconds ? `${time}:${pad(date.getSeconds())}` : time}`;
}

/** What `todayLocal` answers while `withToday` runs, if anything. */
let todayOverride: string | undefined;

/**
 * Today's calendar date as `YYYY-MM-DD`: here, or in the time zone a
 * `withToday` around the call names.
 */
export function todayLocal(): string {
  return todayOverride ?? formatLocalDate(new Date());
}

/**
 * Run `run` with `today` as the date `'today'` means, then go back to the
 * local one. Synchronous, so two checks for respondents in different zones
 * never see each other's date. `undefined` changes nothing.
 */
export function withToday<T>(today: string | undefined, run: () => T): T {
  if (today === undefined) return run();
  const previous = todayOverride;
  todayOverride = today;
  try {
    return run();
  } finally {
    todayOverride = previous;
  }
}

/** Today's date as `YYYY-MM-DD` in `timeZone` (an IANA name); throws a RangeError for an unknown one. */
export function todayIn(timeZone: string): string {
  // en-CA writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Whole calendar days to add to a `YYYY-MM-DD`; DST-safe. */
export function addDays(value: string, days: number): string {
  const date = parseLocalDate(value);
  if (!date) return value;
  date.setDate(date.getDate() + days);
  return formatLocalDate(date);
}

/**
 * Compare two `YYYY-MM-DD` strings. Lexical order equals calendar order for
 * this format, so no parsing is needed.
 */
export function compareLocalDates(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Resolve a date bound written in a schema: a `YYYY-MM-DD`, or `'today'`.
 * Anything else is ignored.
 */
export function resolveDateBound(bound: unknown): string | undefined {
  if (bound === 'today') return todayLocal();
  return typeof bound === 'string' && parseLocalDate(bound) ? bound.slice(0, 10) : undefined;
}

/**
 * The effective earliest and latest selectable dates for a date field,
 * combining explicit bounds with "disable past" / "disable future".
 */
export function dateBounds(props: {
  minDate?: unknown;
  maxDate?: unknown;
  disablePast?: unknown;
  disableFuture?: unknown;
}): { min?: string; max?: string } {
  let min = resolveDateBound(props.minDate);
  let max = resolveDateBound(props.maxDate);
  const today = todayLocal();
  if (props.disablePast && (!min || compareLocalDates(min, today) < 0)) min = today;
  if (props.disableFuture && (!max || compareLocalDates(max, today) > 0)) max = today;
  return { min, max };
}

/** Format a stored date for display in `locale`, e.g. "15 Jan 2026". */
export function formatDateForDisplay(
  value: unknown,
  locale?: string,
  options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
): string {
  const date = parseLocalDate(value);
  if (!date) return '';
  try {
    return new Intl.DateTimeFormat(locale, options).format(date);
  } catch {
    return formatLocalDate(date);
  }
}

/**
 * Format a stored date with a display pattern: `YYYY`, `MM`, `DD`, `MMM`
 * (short month name in `locale`), `MMMM` (full month name). Without a
 * pattern the locale's medium date is used, e.g. "15 Jan 2026".
 */
export function formatDatePattern(value: unknown, pattern?: string, locale?: string): string {
  const date = parseLocalDate(value);
  if (!date) return '';
  if (!pattern) return formatDateForDisplay(value, locale);
  const month = (style: 'short' | 'long') => {
    try {
      return new Intl.DateTimeFormat(locale, { month: style }).format(date);
    } catch {
      return String(date.getMonth() + 1);
    }
  };
  return pattern.replace(/YYYY|MMMM|MMM|MM|DD/g, (token) => {
    switch (token) {
      case 'YYYY':
        return String(date.getFullYear());
      case 'MMMM':
        return month('long');
      case 'MMM':
        return month('short');
      case 'MM':
        return pad(date.getMonth() + 1);
      default:
        return pad(date.getDate());
    }
  });
}
