/**
 * A cron schedule in the editor's language, e.g. “Every weekday at 09:00”.
 * `describeCron` in workflow-core says the same in English only; this gives
 * the same sentences from the UI strings, with day and month names from Intl.
 */
import { parseCron } from '@kraftwizard/workflow-core';
import { intlLocale, type Translate } from '../i18n/translate';

/** `Intl.ListFormat` (ES2021), typed here: the package's lib is ES2020. */
const ListFormat = (Intl as unknown as { ListFormat: new (locale: string, o: { type: 'conjunction' }) => { format(items: string[]): string } }).ListFormat;
const pad = (n: number) => String(n).padStart(2, '0');
const enOrdinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase() + s.slice(1);

/** The schedule as a sentence, or “Invalid schedule” / “No schedule”. */
export function describeSchedule(expression: string, t: Translate): string {
  const parsed = parseCron(expression);
  if (!parsed.ok) return expression ? t('cron.invalid') : t('cron.none');
  const s = parsed.schedule;
  const locale = intlLocale(t.locale);
  const list = (items: string[]) => (items.length > 1 ? new ListFormat(locale, { type: 'conjunction' }).format(items) : items[0]);
  // 2026-11-01 was a Sunday: day 0 of cron's weeks.
  const day = (d: number) => new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2026, 10, 1 + d));
  const month = (m: number) => new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2026, m - 1, 1));
  const [mi, ho, , mo, dw] = expression.trim().split(/\s+/);
  let when = t('cron.everyDay');
  if (dw === '1-5') when = t('cron.weekdays');
  else if (dw === '0,6' || dw === '6,0') when = t('cron.weekends');
  else if (!s.anyWeekday) when = t('cron.onDays', { days: list([...s.weekday].sort().map(day)) });
  else if (!s.anyDayOfMonth) {
    const days = list([...s.dayOfMonth].sort((a, b) => a - b).map((n) => (t.locale === 'en' ? enOrdinal(n) : String(n))));
    when = mo === '*' ? t('cron.monthly', { days }) : t('cron.yearly', { days, months: list([...s.month].sort((a, b) => a - b).map(month)) });
  }
  const everyDay = when === t('cron.everyDay');
  const withWhen = (what: string) => (everyDay ? what : t('cron.and', { what, when: lowerFirst(when) }));
  if (/^\*\/\d+$/.test(mi) && ho === '*') return withWhen(t.n('cron.everyMinutes', Number(mi.slice(2))));
  if (mi === '*' && ho === '*') return withWhen(t('cron.everyMinute'));
  if (s.minute.size === 1 && ho === '*') return t('cron.hourly', { when, m: pad([...s.minute][0]) });
  if (s.minute.size === 1 && s.hour.size <= 3) {
    const m = [...s.minute][0];
    return t('cron.at', { when, times: list([...s.hour].sort((a, b) => a - b).map((h) => `${pad(h)}:${pad(m)}`)) });
  }
  return t('cron.raw', { expr: expression.trim() });
}
