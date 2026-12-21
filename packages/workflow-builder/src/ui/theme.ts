import { useState, type RefObject } from 'react';
import { useIsoLayoutEffect } from './layout';

/**
 * The host page's light or dark: the background behind the component,
 * else, on a page without one, the `color-scheme` it declares, with the
 * system's choosing when it takes either.
 */
function hostScheme(el: Element): 'light' | 'dark' {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const [r, g, b, a = 1] =
      getComputedStyle(e)
        .backgroundColor.match(/[\d.]+/g)
        ?.map(Number) ?? [];
    if (b !== undefined && a > 0) return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128 ? 'dark' : 'light';
  }
  const scheme = getComputedStyle(el).colorScheme ?? '';
  return scheme.includes('dark') && (!scheme.includes('light') || matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
}

/**
 * The `data-kw-theme` for a component: `light` or `dark` as given, or, for
 * `inherit` (the default), the host page's, followed as the host switches
 * with a class or attribute on `<html>` or `<body>`, or the system changes.
 */
export function useTheme(root: RefObject<HTMLElement | null>, theme?: 'inherit' | 'light' | 'dark' | null): 'light' | 'dark' | undefined {
  const follow = !theme || theme === 'inherit';
  const [host, setHost] = useState<'light' | 'dark'>();
  useIsoLayoutEffect(() => {
    const el = root.current?.parentElement;
    if (!follow || !el) return;
    const update = () => setHost(hostScheme(el));
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true });
    mo.observe(document.body, { attributes: true });
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener?.('change', update);
    return () => {
      mo.disconnect();
      mq.removeEventListener?.('change', update);
    };
  }, [root, follow]);
  return follow ? host : theme;
}
