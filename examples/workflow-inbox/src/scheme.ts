import { useSyncExternalStore } from 'react';

const query = () => window.matchMedia('(prefers-color-scheme: dark)');

/**
 * The forms renderer's theme for the system's light or dark setting, as the
 * page's own styles follow it: the default theme, or the themes package's
 * dark one.
 */
export function useFormTheme(): { theme: string; colorScheme: 'light' | 'dark' } {
  const scheme = useSyncExternalStore(
    (onChange) => {
      const q = query();
      q.addEventListener('change', onChange);
      return () => q.removeEventListener('change', onChange);
    },
    () => (query().matches ? 'dark' : 'light')
  );
  return scheme === 'dark' ? { theme: 'dark', colorScheme: 'dark' } : { theme: 'default', colorScheme: 'light' };
}
