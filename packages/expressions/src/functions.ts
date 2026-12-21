/**
 * Functions available to expressions.
 *
 * This is the whole vocabulary — the interpreter only calls a name that
 * resolves to a function in the scope it is given, so anything absent here
 * simply does not exist to an expression author.
 *
 * The ones that can make a value much larger than their input — `replace`,
 * `concat`, `join`, `split` — work out the size first and refuse past the
 * interpreter's limits, rather than build a huge value and then check it.
 */
import { assertAllowedKey, checkExponent, checkSize, ensureLength, ExpressionError, hasOwn, toJson, toText } from './interpreter';

const num = (value: unknown): number => {
  const n = Number(Array.isArray(value) ? toText(value) : value);
  return Number.isFinite(n) ? n : 0;
};

const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The arguments' numbers, a list's items in place of the list, without blanks. */
const readings = (vs: unknown[]): number[] => vs.flat().filter((v) => v != null && v !== '' && !Number.isNaN(Number(v))).map(Number);

const plus = (a: number, b: number) => a + b;

/** The arguments as numbers, a list's items in place of the list, folded by `pick`; 0 for none. */
const fold = (vs: unknown[], pick: (a: number, b: number) => number): number => {
  const ns = vs.flatMap((v) => (Array.isArray(v) ? v : [v])).map(num);
  return ns.length ? ns.reduce((a, b) => pick(a, b)) : 0;
};

const pad = (n: number) => String(n).padStart(2, '0');

const text = (value: unknown): string => (value == null ? '' : toText(value));

const isBlank = (v: unknown): boolean =>
  v == null || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && Object.keys(v as object).length === 0);

/** The domain of an email address or URL: `jordan@northwind.io` → `northwind.io`. */
function domainOf(value: unknown): string {
  const source = text(value).trim();
  const at = source.lastIndexOf('@');
  if (at !== -1) return source.slice(at + 1).toLowerCase();
  const host = /^(?:[a-z][a-z0-9+.-]*:\/\/)?([^/?#:]+)/i.exec(source);
  return host ? host[1].toLowerCase().replace(/^www\./, '') : '';
}

/** The value at `path` inside `value`: own properties only, never the prototype chain. */
function lookup(value: unknown, path: unknown, fallback: unknown): unknown {
  const keys = Array.isArray(path) ? path.map(text) : text(path).split('.').filter((key) => key !== '');
  let current: unknown = value;
  for (const key of keys) {
    assertAllowedKey(key);
    if (current == null || typeof current !== 'object' || !hasOwn(current, key)) return fallback;
    current = (current as Record<string, unknown>)[key];
  }
  // A function is never data an expression should hold.
  return current == null || typeof current === 'function' ? fallback : current;
}

/* --- time zones ------------------------------------------------------------ */

const DAY = 86_400_000;
const zones = new Map<string, Intl.DateTimeFormat>();

/** A formatter for `timeZone`; an unknown zone is an error, not a silent UTC. */
function zone(timeZone: unknown): Intl.DateTimeFormat {
  const name = timeZone == null || timeZone === '' ? 'UTC' : text(timeZone);
  let format = zones.get(name);
  if (!format) {
    try {
      format = new Intl.DateTimeFormat('en-US', {
        timeZone: name,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      throw new ExpressionError(`Unknown time zone: ${name}`);
    }
    if (zones.size >= 64) zones.clear();
    zones.set(name, format);
  }
  return format;
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** What a clock in `timeZone` shows at `instant`. */
function wallClock(instant: number, timeZone: unknown): WallClock {
  const parts: Record<string, number> = {};
  for (const part of zone(timeZone).formatToParts(instant)) if (part.type !== 'literal') parts[part.type] = Number(part.value);
  return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour % 24, minute: parts.minute, second: parts.second };
}

/** The instant a clock in `timeZone` shows `wall`; across a clock change, the later reading. */
function fromWallClock(wall: WallClock, timeZone: unknown): number {
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
  const offset = (at: number) => {
    const w = wallClock(at, timeZone);
    return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - Math.floor(at / 1000) * 1000;
  };
  const first = asUtc - offset(asUtc);
  return asUtc - offset(first);
}

/** A date-time value as an instant in ms, else null. Read a date alone as `wallTime` first. */
const instantOf = (value: unknown): number | null => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime();
  const source = text(value).trim();
  if (!source) return null;
  const ms = new Date(source).getTime();
  return Number.isNaN(ms) ? null : ms;
};

const isoDay = (y: number, m: number, d: number) => `${String(y).padStart(4, '0')}-${pad(m)}-${pad(d)}`;

/**
 * A date, or a date-time without a zone as a date-time field holds it
 * (`2026-03-01T09:30`, seconds optional): a calendar's or a clock's reading,
 * not an instant. `new Date()` read a date as UTC midnight (in New York
 * `year('2024-01-01')` was 2023) and a zone-less date-time in the zone of
 * whichever machine ran the expression, so a browser and a server worked out
 * different days and times from the same answer (F-12). Each is read as that
 * reading in UTC, its sums done there, and a result written in its own shape.
 */
const READING = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?)?$/;

const wallTime = (value: unknown): { at: number; date: boolean; like: (at: number) => string } | null => {
  const source = typeof value === 'string' ? value.trim() : '';
  const at = READING.test(source) ? Date.parse(`${source.slice(0, 10)}T${source.slice(11) || '00:00'}Z`) : NaN;
  return Number.isNaN(at)
    ? null
    : { at, date: source.length === 10, like: (next) => new Date(next).toISOString().slice(0, source.length).replace('T', source[10]) };
};

/** The calendar day of a date, or of a date-time in `timeZone`. */
function dayIn(value: unknown, timeZone: unknown): [number, number, number] | null {
  const wall = wallTime(value);
  const at = wall ? wall.at : instantOf(value);
  if (at === null) return null;
  const w = wallClock(at, wall ? 'UTC' : timeZone);
  return [w.year, w.month, w.day];
}

export const builtInFunctions: Record<string, (...args: never[]) => unknown> = {
  // --- math ---------------------------------------------------------------
  abs: ((v: unknown) => Math.abs(num(v))) as never,
  ceil: ((v: unknown) => Math.ceil(num(v))) as never,
  floor: ((v: unknown) => Math.floor(num(v))) as never,
  round: ((v: unknown, places?: unknown) => {
    const factor = 10 ** num(places ?? 0);
    return Math.round(num(v) * factor) / factor;
  }) as never,
  // A list's items count in its place: `max(prices)` read the list as one
  // number, which was 0. Folded rather than spread, so a long list is not
  // more arguments than an engine takes; nothing to compare is 0, as `sum`.
  min: ((...vs: unknown[]) => fold(vs, Math.min)) as never,
  max: ((...vs: unknown[]) => fold(vs, Math.max)) as never,
  sqrt: ((v: unknown) => Math.sqrt(num(v))) as never,
  pow: ((v: unknown, e: unknown) => num(v) ** checkExponent(num(e))) as never,
  /** The natural logarithm. */
  log: ((v: unknown) => Math.log(num(v))) as never,
  log10: ((v: unknown) => Math.log10(num(v))) as never,
  exp: ((v: unknown) => Math.exp(num(v))) as never,
  /** `x` as text with `places` decimals: `fixed(2.5, 2)` is `"2.50"`. */
  fixed: ((v: unknown, places?: unknown) => num(v).toFixed(Math.min(20, Math.max(0, Math.trunc(num(places)))))) as never,

  // --- aggregation --------------------------------------------------------
  sum: ((v: unknown) => arr(v).reduce<number>((total, item) => total + num(item), 0)) as never,
  avg: ((v: unknown) => {
    const items = arr(v);
    if (items.length === 0) return 0;
    return items.reduce<number>((total, item) => total + num(item), 0) / items.length;
  }) as never,
  count: ((v: unknown) => arr(v).length) as never,
  /** `sum` of one column of rows: `sum(rows)` read each row as a number, and gave 0. */
  sumOf: ((rows: unknown, key: unknown) => {
    const k = toText(key);
    return readings(arr(rows).map((row) => (row != null && hasOwn(row, k) ? (row as Record<string, unknown>)[k] : null))).reduce(plus, 0);
  }) as never,
  /** The middle reading, of a list or of the arguments. Blanks are no reading. */
  median: ((...vs: unknown[]) => {
    const ns = readings(vs).sort((a, b) => a - b);
    const half = ns.length >> 1;
    return ns.length ? (ns.length % 2 ? ns[half] : (ns[half - 1] + ns[half]) / 2) : 0;
  }) as never,
  /** The sample standard deviation, of a list or of the arguments. Blanks are no reading. */
  stdev: ((...vs: unknown[]) => {
    const ns = readings(vs);
    if (ns.length < 2) return 0;
    const mean = ns.reduce(plus) / ns.length;
    return Math.sqrt(ns.reduce((total, n) => total + (n - mean) ** 2, 0) / (ns.length - 1));
  }) as never,

  // --- string -------------------------------------------------------------
  concat: ((...vs: unknown[]) => {
    const parts = vs.map((v) => text(v));
    ensureLength(parts.reduce((total, part) => total + part.length, 0));
    return parts.join('');
  }) as never,
  upper: ((v: unknown) => text(v).toUpperCase()) as never,
  lower: ((v: unknown) => text(v).toLowerCase()) as never,
  trim: ((v: unknown) => text(v).trim()) as never,
  len: ((v: unknown) => (Array.isArray(v) ? v.length : text(v).length)) as never,
  substring: ((v: unknown, start: unknown, end?: unknown) =>
    text(v).substring(num(start), end === undefined ? undefined : num(end))) as never,
  replace: ((v: unknown, search: unknown, replacement: unknown) => {
    const source = text(v);
    const find = toText(search);
    const by = toText(replacement);
    const parts = source.split(find);
    // An empty `search` splits between every character, so a long
    // `replacement` multiplies the text's length by its own.
    ensureLength(source.length + (parts.length - 1) * (by.length - find.length));
    return parts.join(by);
  }) as never,
  split: ((v: unknown, separator: unknown) => checkSize(text(v).split(toText(separator)))) as never,
  join: ((v: unknown, separator: unknown) => {
    const parts = arr(v).map((item) => text(item));
    const by = toText(separator ?? ',');
    ensureLength(parts.reduce((total, part) => total + part.length, 0) + Math.max(parts.length - 1, 0) * by.length);
    return parts.join(by);
  }) as never,
  contains: ((haystack: unknown, needle: unknown) =>
    Array.isArray(haystack)
      ? haystack.includes(needle)
      : text(haystack).includes(toText(needle))) as never,
  startsWith: ((v: unknown, prefix: unknown) =>
    text(v).startsWith(toText(prefix))) as never,
  endsWith: ((v: unknown, suffix: unknown) => text(v).endsWith(toText(suffix))) as never,

  // --- logic --------------------------------------------------------------
  ifElse: ((condition: unknown, whenTrue: unknown, whenFalse: unknown) =>
    condition ? whenTrue : whenFalse) as never,
  isEmpty: ((v: unknown) =>
    v == null ||
    v === '' ||
    (Array.isArray(v) && v.length === 0) ||
    (typeof v === 'object' && Object.keys(v as object).length === 0)) as never,
  coalesce: ((...vs: unknown[]) => vs.find((v) => v != null && v !== '')) as never,

  // --- conversion ---------------------------------------------------------
  toNumber: ((v: unknown) => num(v)) as never,
  toString: ((v: unknown) => text(v)) as never,
  toBoolean: ((v: unknown) => Boolean(v)) as never,

  // --- formatting ---------------------------------------------------------
  formatNumber: ((v: unknown, locale?: unknown) =>
    new Intl.NumberFormat(locale ? String(locale) : undefined).format(num(v))) as never,
  formatCurrency: ((v: unknown, currency?: unknown, locale?: unknown) =>
    new Intl.NumberFormat(locale ? String(locale) : undefined, {
      style: 'currency',
      currency: currency ? String(currency) : 'USD',
    }).format(num(v))) as never,

  // --- dates --------------------------------------------------------------
  // `now` is deliberately a function rather than a constant so an expression
  // that does not call it stays deterministic.
  now: (() => new Date().toISOString()) as never,
  /** Today's date where the form is filled in, as a date field holds it. */
  today: (() => {
    const date = new Date();
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }) as never,
  // As the calendar reads it: a date's own year, as a date field holds it
  // (`new Date()` read `2024-01-01` as UTC midnight, 2023 west of UTC), and
  // an instant's in UTC, as the other date functions read one by default,
  // not in the zone of whichever machine runs the expression (F-12).
  year: ((v: unknown) => dayIn(v, 'UTC')?.[0] ?? NaN) as never,
  daysBetween: ((a: unknown, b: unknown, timeZone?: unknown) => {
    if (timeZone != null && timeZone !== '') {
      // Calendar days between the two dates as a clock there shows them.
      const start = dayIn(a, timeZone);
      const end = dayIn(b, timeZone);
      if (!start || !end) return 0;
      return Math.round((Date.UTC(end[0], end[1] - 1, end[2]) - Date.UTC(start[0], start[1] - 1, start[2])) / DAY);
    }
    // A date or a zone-less date-time as its calendar reads it, an instant
    // as itself: the same on every machine. Rounded, so a day of 23 or 25
    // hours across a clock change is a day.
    const from = wallTime(a)?.at ?? instantOf(a);
    const to = wallTime(b)?.at ?? instantOf(b);
    return from === null || to === null ? 0 : Math.round((to - from) / DAY);
  }) as never,
  /** The date a clock in `timeZone` (UTC by default) shows, as `YYYY-MM-DD`. A date alone is returned as it is. */
  dateIn: ((v: unknown, timeZone?: unknown) => {
    const day = dayIn(v, timeZone);
    return day ? isoDay(...day) : '';
  }) as never,
  /** The time a clock in `timeZone` (UTC by default) shows, as `HH:mm`. */
  timeIn: ((v: unknown, timeZone?: unknown) => {
    const wall = wallTime(v);
    // A date alone has no time.
    const at = wall ? (wall.date ? null : wall.at) : instantOf(v);
    if (at === null) return '';
    const w = wallClock(at, wall ? 'UTC' : timeZone);
    return `${pad(w.hour)}:${pad(w.minute)}`;
  }) as never,
  /**
   * `days` calendar days later. A date stays a date. A date-time keeps the
   * time a clock in `timeZone` (UTC by default) shows, across a clock change.
   */
  addDays: ((v: unknown, days: unknown, timeZone?: unknown) => {
    const n = Math.trunc(num(days));
    const wall = wallTime(v);
    if (wall) return wall.like(wall.at + n * DAY);
    const at = instantOf(v);
    if (at === null) return '';
    const w = wallClock(at, timeZone);
    const date = new Date(Date.UTC(w.year, w.month - 1, w.day) + n * DAY);
    const result = fromWallClock({ ...w, year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }, timeZone);
    return Number.isFinite(result) && Math.abs(result) <= 8.64e15 ? new Date(result).toISOString() : '';
  }) as never,
  /** `hours` later, as elapsed time. */
  addHours: ((v: unknown, hours: unknown) => {
    const wall = wallTime(v);
    const at = wall ? wall.at : instantOf(v);
    if (at === null) return '';
    const result = at + num(hours) * 3_600_000;
    // A date alone becomes a date-time, an instant.
    return Math.abs(result) > 8.64e15 ? '' : wall && !wall.date ? wall.like(result) : new Date(result).toISOString();
  }) as never,
  /** The day of the week, 1 (Monday) to 7 (Sunday), in `timeZone` (UTC by default). */
  weekday: ((v: unknown, timeZone?: unknown) => {
    const day = dayIn(v, timeZone);
    if (!day) return NaN;
    return ((new Date(Date.UTC(day[0], day[1] - 1, day[2])).getUTCDay() + 6) % 7) + 1;
  }) as never,

  // --- text, lists and empty values (shared with pipes) -------------------
  /** The domain of an email address or URL. */
  domain: ((v: unknown) => domainOf(v)) as never,
  /** The first item of a list, or the first word of text. */
  first: ((v: unknown) => (Array.isArray(v) ? v[0] : text(v).trim().split(/\s+/)[0] ?? '')) as never,
  /** `fallback` when `v` is empty: null, `''`, an empty list or an object with no keys. */
  default: ((v: unknown, fallback: unknown) => (isBlank(v) ? fallback : v)) as never,
  /** The value as JSON text. */
  json: ((v: unknown) => {
    try {
      return toJson(v ?? null);
    } catch (error) {
      if (error instanceof ExpressionError) throw error;
      throw new ExpressionError('This value can’t be written as JSON');
    }
  }) as never,
  /** The value at a dotted path (`"address.city"`) or list of keys, or `fallback` when there is none. */
  get: ((v: unknown, path: unknown, fallback?: unknown) => lookup(v, path, fallback)) as never,
};

/**
 * Names reserved since the first release: a workflow step can't take one as
 * its ID. Functions added later aren't reserved, so a definition that already
 * uses one as a step ID stays valid — there the step wins, and the function
 * isn't available. Use {@link functionNames} for every name an expression may
 * call.
 */
export const builtInFunctionNames: readonly string[] = Object.freeze([
  'abs', 'ceil', 'floor', 'round', 'min', 'max', 'sqrt', 'pow',
  'sum', 'avg', 'count', 'concat', 'upper', 'lower', 'trim', 'len', 'substring', 'replace', 'split', 'join',
  'contains', 'startsWith', 'endsWith', 'ifElse', 'isEmpty', 'coalesce', 'toNumber', 'toString', 'toBoolean',
  'formatNumber', 'formatCurrency', 'now', 'today', 'year', 'daysBetween',
]);

/** Every name an expression may call. */
export const functionNames: readonly string[] = Object.freeze(Object.keys(builtInFunctions));

/** Functions added after the first release, which aren't reserved as step IDs (see {@link builtInFunctionNames}). */
export const addedFunctionNames: readonly string[] = Object.freeze(functionNames.filter((name) => !builtInFunctionNames.includes(name)));

