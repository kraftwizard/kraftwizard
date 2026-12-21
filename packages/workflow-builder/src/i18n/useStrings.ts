import { useEffect, useState } from 'react';
import type { Locale } from './translate';

/**
 * Loads strings that arrive with later code (`loadErrorStrings`,
 * `loadConnectionStrings`) for a locale, and counts up once they have, for a
 * translate function's dependencies or a screen that waits for them.
 */
export function useStrings(load: (locale: Locale) => Promise<void> | null, locale: Locale, report?: (error: unknown) => void): number {
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    let live = true;
    const p = load(locale);
    // Already loaded: there is nothing to wait for.
    if (!p) setLoaded((n) => n || 1);
    p?.then(
      () => live && setLoaded((n) => n + 1),
      (e) => report?.(e)
    );
    return () => {
      live = false;
    };
  }, [load, locale]); // eslint-disable-line react-hooks/exhaustive-deps
  return loaded;
}
