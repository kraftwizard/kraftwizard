import { useCallback } from 'react';
import { useKraftFormContext } from '../context/KraftFormContext';
import { t } from '../engine/i18nEngine';

/**
 * Translate UI text in the form's locale.
 *
 * The locale was resolved into context (`locale` prop, else
 * `settings.locale`) and then read by nothing, so every component spoke
 * English regardless. `fallback` is returned when the key is missing from
 * every locale, which keeps a custom component readable before its strings
 * are registered.
 */
export function useT() {
  const { locale, localesVersion } = useKraftFormContext();
  return useCallback(
    (key: string, fallback?: string, params?: Record<string, string | number>) => {
      const text = t(key, params, locale);
      return text === key && fallback !== undefined ? fallback : text;
    },
    // A new function once the form's language arrives, for what memoises on it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, localesVersion]
  );
}

/** The form's locale code, for `Intl` formatting. */
export function useLocale(): string {
  return useKraftFormContext().locale;
}
