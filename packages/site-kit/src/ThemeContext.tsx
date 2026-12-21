'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

/**
 * Theme state for the product sites.
 *
 * `'system'` is a real, persistable choice — not just the initial fallback —
 * so a visitor who has never touched the toggle keeps following their OS as it
 * changes through the day, and one who picks explicitly keeps that until they
 * pick `'system'` again.
 */
export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

/** The design kit's key, so the site and the kit's pages share a choice. */
export const THEME_STORAGE_KEY = 'kw-theme';

interface ThemeContextValue {
  /** What the user chose, including `'system'`. */
  theme: Theme;
  /** What is actually painted right now. */
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
  /** Switches to the theme not painted now, and keeps that choice. */
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const prefersDark = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-color-scheme: dark)').matches;

/** Mirror the choice onto the document. Kept identical to the pre-paint script. */
function applyTheme(resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.setAttribute('data-theme', resolved);
  root.classList.toggle('dark', resolved === 'dark');
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Seeded to match the pre-paint script's default so the first client render
  // agrees with the server markup; the effect below reconciles immediately.
  const [theme, setThemeState] = useState<Theme>('system');
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>('dark');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      setThemeState(stored);
    }
    setSystemTheme(prefersDark() ? 'dark' : 'light');
  }, []);

  // Keep following the OS while the choice is `'system'`. Without this a
  // visitor who never touched the toggle stayed on whatever the OS reported at
  // load and never tracked a later change.
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) =>
      setSystemTheme(event.matches ? 'dark' : 'light');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme = theme === 'system' ? systemTheme : theme;

  useEffect(() => {
    if (!mounted) return;
    applyTheme(resolvedTheme);
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme, resolvedTheme, mounted]);

  const setTheme = useCallback((next: Theme) => setThemeState(next), []);

  const toggleTheme = useCallback(() => {
    setThemeState(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme]);

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme, toggleTheme }),
    [theme, resolvedTheme, setTheme, toggleTheme]
  );

  // The provider is always rendered. It used to return bare `children` until
  // mounted, so every consumer on the first paint silently fell through to the
  // no-provider stub below and rendered as if the theme were fixed.
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    // Rendering outside the provider is a mistake, but a marketing page
    // should not blank out over it.
    return {
      theme: 'system',
      resolvedTheme: 'dark',
      setTheme: () => {},
      toggleTheme: () => {},
    };
  }
  return context;
}

/**
 * Runs before first paint, inlined into `<head>`.
 *
 * React cannot do this: the document is painted before hydration, so a
 * React-driven theme lands one frame late and every visitor sees a flash of
 * the wrong background. Keep this in sync with `applyTheme` above.
 */
export const themeInitScript = `(function(){try{var s=localStorage.getItem('${THEME_STORAGE_KEY}');var d=s==='light'||s==='dark'?s:(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var r=document.documentElement;r.setAttribute('data-theme',d);r.classList.toggle('dark',d==='dark');}catch(e){}document.documentElement.classList.add('site-js');})();`;

export default ThemeContext;
