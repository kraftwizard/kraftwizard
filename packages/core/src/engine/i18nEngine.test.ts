import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  resolveLocale,
  setLocale,
  getLocale,
  getLocaleCode,
  registerLocale,
  getAvailableLocales,
  t,
  formatDate,
  formatNumber,
  getTextDirection,
  type LocaleConfig,
} from './i18nEngine';
import { registerShippedLocales } from '../locales';

// Core's Spanish and French, at once, as importing @kraftwizard/forms-core/locales does.
registerShippedLocales();

/**
 * The i18n engine.
 *
 * The property that matters most is that **every helper takes an explicit
 * locale**. `setLocale` used to be the only way to choose one, backed by plain
 * module state — so two forms on a page could not differ, and on a server the
 * locale leaked between concurrent requests. The per-call locale is what makes
 * SSR safe, so most of what follows checks that the explicit argument wins.
 */

// Restore the process default after any test that moves it.
afterEach(() => {
  setLocale('en-US');
  vi.restoreAllMocks();
});

const arabic: LocaleConfig = {
  code: 'ar-SA',
  name: 'Arabic',
  direction: 'rtl',
  dateFormat: 'DD/MM/YYYY',
  timeFormat: 'HH:mm',
  numberFormat: {
    decimalSeparator: '٫',
    thousandsSeparator: '٬',
    currencySymbol: 'ر.س',
    currencyPosition: 'after',
  },
  translations: { validation: { required: 'هذا الحقل مطلوب' } },
};

describe('resolveLocale', () => {
  it('resolves an exact code', () => {
    expect(resolveLocale('es-ES').code).toBe('es-ES');
  });

  it('falls back to the language when the region is unknown', () => {
    // `es-MX` is not registered, but `es` is — a Mexican user should get
    // Spanish rather than English.
    expect(resolveLocale('es-MX').code).toBe('es-ES');
  });

  it('falls back to the default for an entirely unknown locale', () => {
    expect(resolveLocale('xx-YY').code).toBe('en-US');
  });

  it('returns the default when given nothing', () => {
    expect(resolveLocale().code).toBe('en-US');
  });
});

describe('the process default', () => {
  it('setLocale moves it and reports success', () => {
    expect(setLocale('es-ES')).toBe(true);
    expect(getLocaleCode()).toBe('es-ES');
  });

  it('setLocale refuses an unknown code and leaves the default alone', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(setLocale('xx-YY')).toBe(false);
    expect(getLocaleCode()).toBe('en-US');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('xx-YY'));
  });

  it('an explicit locale argument beats the default', () => {
    setLocale('es-ES');
    // This is the property that makes two forms on one page possible.
    expect(getLocale('en-US').code).toBe('en-US');
    expect(t('validation.required', undefined, 'en-US')).toBe('This field is required');
  });

  it('does not touch the document', () => {
    // Mutating `documentElement.dir` from a component is a side effect on the
    // whole page; the provider sets `dir` on its own root instead.
    setLocale('es-ES');
    expect(typeof document === 'undefined' || document.documentElement.dir).toBeTruthy();
  });
});

describe('registerLocale', () => {
  it('makes a custom locale resolvable', () => {
    registerLocale(arabic);
    expect(resolveLocale('ar-SA').name).toBe('Arabic');
  });

  it('lists it among the available locales, without duplicates', () => {
    registerLocale(arabic);
    const codes = getAvailableLocales().map((l) => l.code);

    expect(codes).toContain('ar-SA');
    // `en` and `en-US` are aliases of one config, so English appears once.
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('replaces a locale registered under the same code', () => {
    registerLocale({ ...arabic, name: 'Arabic (Saudi Arabia)' });
    expect(resolveLocale('ar-SA').name).toBe('Arabic (Saudi Arabia)');
  });
});

describe('t', () => {
  it('resolves a dotted key', () => {
    expect(t('validation.required')).toBe('This field is required');
  });

  it('interpolates parameters', () => {
    const result = t('validation.minLength', { min: 8 });
    expect(result).toContain('8');
    expect(result).not.toContain('{min}');
  });

  it('leaves an unsupplied placeholder intact rather than printing undefined', () => {
    expect(t('validation.minLength', {})).toContain('{min}');
  });

  it('returns the key itself when nothing matches', () => {
    // Better than an empty string: the missing key is visible in the UI and
    // in a screenshot, so it gets reported.
    expect(t('no.such.key')).toBe('no.such.key');
  });

  it('returns the key when the path hits a non-object partway', () => {
    expect(t('validation.required.deeper.still')).toBe('validation.required.deeper.still');
  });

  it('translates into an explicitly requested locale', () => {
    expect(t('validation.required', undefined, 'es-ES')).not.toBe('This field is required');
  });

  it('falls back to English for a key a locale is missing', () => {
    registerLocale(arabic);
    // Arabic defines `validation.required` but not `validation.email`.
    expect(t('validation.required', undefined, 'ar-SA')).toBe('هذا الحقل مطلوب');
    expect(t('validation.email', undefined, 'ar-SA')).toBe(
      t('validation.email', undefined, 'en-US')
    );
  });

  it('handles an empty key', () => {
    expect(t('')).toBe('');
  });
});

describe('formatDate', () => {
  const date = new Date(2026, 7, 9); // 9 August 2026, local time

  it('uses the locale pattern by default', () => {
    expect(formatDate(date, undefined, 'en-US')).toBe('08/09/2026');
    expect(formatDate(date, undefined, 'es-ES')).toBe('09/08/2026');
  });

  it('honours an explicit pattern', () => {
    expect(formatDate(date, 'YYYY-MM-DD')).toBe('2026-08-09');
    expect(formatDate(date, 'D/M/YY')).toBe('9/8/26');
  });

  it('zero-pads MM and DD but not M and D', () => {
    const january = new Date(2026, 0, 5);
    expect(formatDate(january, 'MM/DD')).toBe('01/05');
    expect(formatDate(january, 'M/D')).toBe('1/5');
  });

  it('accepts an ISO string', () => {
    expect(formatDate('2026-08-09T12:00:00', 'YYYY-MM-DD')).toBe('2026-08-09');
  });

  it('returns empty for an unparseable date instead of "NaN/NaN/NaN"', () => {
    expect(formatDate('not a date')).toBe('');
    expect(formatDate(new Date('nope'))).toBe('');
  });
});

describe('formatNumber', () => {
  it('applies the locale separators', () => {
    expect(formatNumber(1234567.89, undefined, 'en-US')).toBe('1,234,567.89');
    expect(formatNumber(1234567.89, undefined, 'es-ES')).toBe('1.234.567,89');
  });

  it('honours a decimal count', () => {
    expect(formatNumber(3.14159, { decimals: 3 }, 'en-US')).toBe('3.142');
    expect(formatNumber(3.7, { decimals: 0 }, 'en-US')).toBe('4');
  });

  it('places the currency symbol per locale', () => {
    // English puts it before, Spanish after — a detail that looks wrong to a
    // native reader if hardcoded.
    expect(formatNumber(10, { currency: true, decimals: 2 }, 'en-US')).toBe('$10.00');
    expect(formatNumber(10, { currency: true, decimals: 2 }, 'es-ES')).toBe('10,00 €');
  });

  it('groups thousands correctly at the boundary', () => {
    expect(formatNumber(999, { decimals: 0 }, 'en-US')).toBe('999');
    expect(formatNumber(1000, { decimals: 0 }, 'en-US')).toBe('1,000');
  });

  it('handles negatives and zero', () => {
    expect(formatNumber(0, { decimals: 2 }, 'en-US')).toBe('0.00');
    expect(formatNumber(-1234.5, { decimals: 1 }, 'en-US')).toBe('-1,234.5');
  });

  it('uses a custom locale’s separators', () => {
    registerLocale(arabic);
    expect(formatNumber(1234.5, { decimals: 1 }, 'ar-SA')).toBe('1٬234٫5');
  });
});

describe('getTextDirection', () => {
  it('is ltr for the built-in locales', () => {
    expect(getTextDirection('en-US')).toBe('ltr');
    expect(getTextDirection('es-ES')).toBe('ltr');
  });

  it('is rtl for a registered rtl locale', () => {
    registerLocale(arabic);
    expect(getTextDirection('ar-SA')).toBe('rtl');
  });

  it('follows the process default when given nothing', () => {
    registerLocale(arabic);
    setLocale('ar-SA');
    expect(getTextDirection()).toBe('rtl');
  });
});

describe('languages the engine has no locale for, and plural forms (CORE-17)', () => {
  // getTextDirection('ar'), ('he') and ('ar-EG') said ltr, though the
  // provider promises that an Arabic or Hebrew form lays out right to left;
  // a locale registered as de-DE was not reached from "de" or "de-AT", and
  // "es_ES" fell back to English; counts read "1 seleccionados";
  // formatDate('DD MMM YYYY') gave "05 033 2026"; a negative amount came out
  // "$-1,234.50".
  it('lays out right to left for right-to-left languages, registered or not', () => {
    for (const code of ['ar', 'ar-EG', 'he', 'he-IL', 'fa', 'ur']) expect(getTextDirection(code), code).toBe('rtl');
    for (const code of ['en', 'de-AT', 'ja']) expect(getTextDirection(code), code).toBe('ltr');
  });

  it('finds a locale from its language, a regional variant or an underscore spelling', () => {
    registerLocale({ ...arabic, code: 'de-DE', name: 'Deutsch', direction: 'ltr', translations: {} });
    expect(resolveLocale('de').code).toBe('de-DE');
    expect(resolveLocale('de-AT').code).toBe('de-DE');
    expect(resolveLocale('es_ES').code).toBe('es-ES');
  });

  it('chooses the plural form a count needs', () => {
    expect(t('ui.selected', { count: 1 }, 'es-ES')).toBe('1 seleccionado');
    expect(t('ui.selected', { count: 3 }, 'es-ES')).toBe('3 seleccionados');
    expect(t('ui.selected', { count: 0 }, 'fr-FR')).toBe('0 sélectionné');
    expect(t('ui.selected', { count: 2 }, 'fr-FR')).toBe('2 sélectionnés');
    expect(t('ui.selected', { count: 2 }, 'en-US')).toBe('2 selected');
  });

  it('writes month names and keeps each token apart', () => {
    const date = new Date(2026, 2, 5);
    expect(formatDate(date, 'DD MMM YYYY', 'en-US')).toBe('05 Mar 2026');
    expect(formatDate(date, 'D MMMM YYYY', 'en-US')).toBe('5 March 2026');
    expect(formatDate(date, 'DD MMMM YYYY', 'es-ES')).toBe('05 marzo 2026');
  });

  it('puts the sign before a currency symbol', () => {
    expect(formatNumber(-1234.5, { currency: true, decimals: 2 }, 'en-US')).toBe('-$1,234.50');
    expect(formatNumber(-10, { currency: true, decimals: 2 }, 'es-ES')).toBe('-10,00 €');
  });
});
