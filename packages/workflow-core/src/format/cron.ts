/**
 * Five-field cron in an explicit IANA time zone.
 *
 *   minute hour day-of-month month weekday     e.g. `0 9 * * 1-5`
 *
 * Each field takes `*`, numbers, ranges `a-b`, steps `*\/n` or `a-b/n`, and
 * comma lists. Weekday 0 and 7 are both Sunday. As in classic cron, when both
 * day of month and weekday are restricted, a day matching either runs.
 *
 * Daylight saving: a wall time skipped in spring runs once, at the same
 * offset after the gap; a wall time that happens twice in autumn runs once,
 * the first time.
 */

/** A parsed cron expression: the minutes, hours, days, months and weekdays it matches. */
export interface CronSchedule {
  minute: Set<number>;
  hour: Set<number>;
  dayOfMonth: Set<number>;
  month: Set<number>;
  weekday: Set<number>;
  anyDayOfMonth: boolean;
  anyWeekday: boolean;
}

/** What {@link parseCron} returns: the parsed schedule, or an error saying which part is wrong. */
export type CronParse = { ok: true; schedule: CronSchedule } | { ok: false; error: string };

const FIELDS: Array<[label: string, min: number, max: number]> = [
  ['minute', 0, 59],
  ['hour', 0, 23],
  ['day of month', 1, 31],
  ['month', 1, 12],
  ['weekday', 0, 7],
];

function parseField(text: string, min: number, max: number, label: string): Set<number> | string {
  const set = new Set<number>();
  for (const part of text.split(',')) {
    const [range, stepText] = part.split('/');
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) return `“${part}” has a bad step in the ${label}`;
    let a: number;
    let b: number;
    if (range === '*') [a, b] = [min, max];
    else if (range.includes('-')) [a, b] = range.split('-').map(Number) as [number, number];
    else [a, b] = [Number(range), stepText === undefined ? Number(range) : max];
    if (!/^[\d*-]+$/.test(range) || !Number.isInteger(a) || !Number.isInteger(b) || a < min || b > max || a > b) {
      return `“${part}” is out of range for the ${label} (${min}–${max})`;
    }
    for (let i = a; i <= b; i += step) set.add(i);
  }
  return set;
}

/**
 * Parses a five-field cron expression. Never throws: a bad expression comes
 * back as `{ ok: false, error }`.
 */
export function parseCron(expression: string): CronParse {
  const parts = String(expression ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length !== 5) {
    return { ok: false, error: 'A cron expression has five parts: minute, hour, day of month, month and weekday' };
  }
  const sets: Set<number>[] = [];
  for (let i = 0; i < 5; i++) {
    const [label, min, max] = FIELDS[i];
    const r = parseField(parts[i], min, max, label);
    if (typeof r === 'string') return { ok: false, error: r };
    sets.push(r);
  }
  if (sets[4].has(7)) {
    sets[4].delete(7);
    sets[4].add(0);
  }
  return {
    ok: true,
    schedule: {
      minute: sets[0],
      hour: sets[1],
      dayOfMonth: sets[2],
      month: sets[3],
      weekday: sets[4],
      anyDayOfMonth: parts[2] === '*',
      anyWeekday: parts[4] === '*',
    },
  };
}

/** Whether `timeZone` is an IANA zone this platform knows. */
export function isTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** The wall clock in `timeZone` at instant `ms`, as if it were UTC. */
export function wallAt(ms: number, timeZone: string): number {
  const p = Object.fromEntries(
    formatter(timeZone)
      .formatToParts(new Date(ms))
      .filter((x) => x.type !== 'literal')
      .map((x) => [x.type, Number(x.value)])
  ) as Record<string, number>;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
}

/** The zone's offset from UTC at instant `ms`, in ms. */
const offsetAt = (ms: number, timeZone: string) => wallAt(ms, timeZone) - Math.floor(ms / 1000) * 1000;

/**
 * The instant a wall time happens in `timeZone`: the first one if it happens
 * twice, or the matching time after the gap if it is skipped.
 */
export function zonedTime(wall: number, timeZone: string): number {
  // The offsets in force a day either side: no zone is more than 14 hours from UTC, so between
  // them they hold the one at this wall time — whichever side of UTC the zone is (G-27).
  const before = offsetAt(wall - 26 * 3_600_000, timeZone);
  const after = offsetAt(wall + 26 * 3_600_000, timeZone);
  const fits = [wall - before, wall - after].filter((t) => wallAt(t, timeZone) === wall);
  // A repeated time happens first at the earlier instant; a skipped one maps, on the offset before the
  // change, to the matching time after the gap.
  return fits.length ? Math.min(...fits) : wall - before;
}

/** The next `count` run times strictly after `from`. */
export function nextRuns(expression: string, timeZone = 'UTC', count = 5, from: Date = new Date()): Date[] {
  const parsed = parseCron(expression);
  if (!parsed.ok) return [];
  const s = parsed.schedule;
  const zone = isTimeZone(timeZone) ? timeZone : 'UTC';
  const start = new Date(wallAt(from.getTime(), zone));
  const hours = [...s.hour].sort((a, b) => a - b);
  const minutes = [...s.minute].sort((a, b) => a - b);
  const out: Date[] = [];
  const seen = new Set<number>();
  // Four years covers every day-of-month and weekday combination, such as 29 February on a Monday.
  for (let k = 0; k < 366 * 4 && out.length < count; k++) {
    const day = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + k));
    const dom = day.getUTCDate();
    if (!s.month.has(day.getUTCMonth() + 1)) continue;
    const domOk = s.dayOfMonth.has(dom);
    const dowOk = s.weekday.has(day.getUTCDay());
    const dayOk = s.anyDayOfMonth && s.anyWeekday ? true : s.anyDayOfMonth ? dowOk : s.anyWeekday ? domOk : domOk || dowOk;
    if (!dayOk) continue;
    for (const h of hours) {
      for (const m of minutes) {
        const t = zonedTime(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), dom, h, m), zone);
        if (t > from.getTime() && !seen.has(t)) {
          seen.add(t);
          out.push(new Date(t));
          if (out.length >= count) return out;
        }
      }
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime()).slice(0, count);
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n: number) => String(n).padStart(2, '0');
const ordinal = (n: number) =>
  `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const listOf = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0]);

/** A schedule in plain English, e.g. “Every weekday at 09:00”. */
export function describeCron(expression: string): string {
  const parsed = parseCron(expression);
  if (!parsed.ok) return expression ? 'Invalid schedule' : 'No schedule';
  const s = parsed.schedule;
  const [mi, ho, , mo, dw] = expression.trim().split(/\s+/);
  let when = 'Every day';
  if (dw === '1-5') when = 'Every weekday';
  else if (dw === '0,6' || dw === '6,0') when = 'Every weekend day';
  else if (!s.anyWeekday) when = `Every ${listOf([...s.weekday].sort().map((d) => DAYS[d]))}`;
  else if (!s.anyDayOfMonth) {
    const days = listOf([...s.dayOfMonth].sort((a, b) => a - b).map(ordinal));
    when = `On the ${days} of ${mo === '*' ? 'every month' : listOf([...s.month].sort((a, b) => a - b).map((m) => MONTHS[m - 1]))}`;
  }
  const suffix = when === 'Every day' ? '' : `, ${when.toLowerCase()}`;
  if (/^\*\/\d+$/.test(mi) && ho === '*') return `Every ${mi.slice(2)} minutes${suffix}`;
  if (mi === '*' && ho === '*') return `Every minute${suffix}`;
  if (s.minute.size === 1 && ho === '*') return `${when} at ${pad([...s.minute][0])} past every hour`;
  if (s.minute.size === 1 && s.hour.size <= 3) {
    const m = [...s.minute][0];
    return `${when} at ${listOf([...s.hour].sort((a, b) => a - b).map((h) => `${pad(h)}:${pad(m)}`))}`;
  }
  return `At ${expression.trim()}`;
}
