import type { Translate } from '../../i18n';

/** `840 ms`, `1.2 s`, `14 s`. */
export const fmtMs = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`);

/** A plural message with an English fallback (`t.n` has none). */
export function plural(t: Translate, key: string, n: number, one: string, other: string, vars: Record<string, string | number> = {}): string {
  const s = t.n(key, n, vars);
  if (!s.startsWith(`${key}.`)) return s;
  const all: Record<string, string | number> = { n, ...vars };
  return (n === 1 ? one : other).replace(/\{(\w+)\}/g, (m, k: string) => (k in all ? String(all[k]) : m));
}

/** "3 minutes ago", in the editor's locale. */
export function relTime(iso: string, locale: string, now = Date.now()): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return iso;
  const s = (at - now) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const abs = Math.abs(s);
  if (abs < 60) return rtf.format(Math.round(s), 'second');
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(s / 86400), 'day');
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(at);
}

/** The exact time in UTC, for a title. */
export function utc(iso: string): string {
  const at = Date.parse(iso);
  return Number.isNaN(at) ? iso : `${new Date(at).toISOString().replace('T', ' ').slice(0, 19)} UTC`;
}

/** `14:02:09`, local time. */
export function clock(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
