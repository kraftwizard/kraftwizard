'use client';

import { useEffect } from 'react';

/**
 * Fades `.site-reveal` sections in as they scroll into view, as the kit does.
 * The stylesheet only hides them under `html.site-js`, so the page reads the
 * same without JavaScript.
 */
export function useReveal(deps: readonly unknown[] = []) {
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>('.site-reveal:not(.is-in)')];
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-in'));
      return;
    }
    const reveal = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          reveal.unobserve(entry.target);
        }),
      { rootMargin: '0px 0px -6% 0px' }
    );
    els.forEach((el) => reveal.observe(el));
    return () => reveal.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
