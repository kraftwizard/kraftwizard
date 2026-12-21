/**
 * Whether `locale` writes the time on a 24-hour clock: British English and
 * most of Europe do, American English doesn't. What a Time and a Date & Time
 * field use when the designer chose no clock, so the two agree in one form.
 */
export function localeUses24Hour(locale: string): boolean {
  try {
    const resolved = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions() as { hour12?: boolean; hourCycle?: string };
    if (resolved.hourCycle) return resolved.hourCycle === 'h23' || resolved.hourCycle === 'h24';
    return resolved.hour12 === false;
  } catch {
    return true;
  }
}
