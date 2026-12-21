import { useEffect, useRef, type RefObject } from 'react';
import { useIsoLayoutEffect } from '../ui/layout';

/**
 * How far a toolbar folds as it runs out of room, whatever its labels' length
 * in a language and whatever a host adds, so its main actions are never cut
 * off or covered. The editor's and the run inspector's both do. Each step adds
 * to the last (`data-fold="123"`, in builder.css):
 *
 *  1. status and unsaved text; a run's trigger and time
 *  2. Redo and Tidy, which are in the … menu
 *  3. zoom, which is in the editor's … menu too; the run inspector's + and − keys do it
 *  4. secondary labels; all of the run inspector's
 *  5. Test run's and Publish's labels: icons, keeping their names
 *  6. past all that, the toolbar scrolls, and Tab brings each control into view
 */
const FOLDS = '123456';
export const REDO_FOLD = 2;
export const ZOOM_FOLD = 3;

/** Folds no further than it takes to fit: in one go, so nothing paints part-way. */
function fit(bar: HTMLElement) {
  // A run's details shrink with their ID, so they can run out of room inside a toolbar that fits.
  const head = bar.querySelector('.kwwb-runhead');
  for (let fold = 0; fold <= FOLDS.length; fold++) {
    bar.dataset.fold = FOLDS.slice(0, fold);
    if (bar.scrollWidth <= bar.clientWidth && (!head || head.scrollWidth <= head.clientWidth)) return;
  }
}

/** Fits the toolbar now, as it resizes, and when `deps`, what it shows, change. */
export function useToolbarFit(bar: RefObject<HTMLElement | null>, deps: unknown[]) {
  // Not on mount: the observer's first call does it before the first paint, once the editor knows its size.
  const mounted = useRef(false);
  useIsoLayoutEffect(() => {
    if (mounted.current && bar.current) fit(bar.current);
    mounted.current = true;
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = bar.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => fit(el));
    observer.observe(el);
    // The web font's labels can be wider than the fallback's.
    void document.fonts?.ready.then(() => fit(el));
    return () => observer.disconnect();
  }, [bar]);
}
