import { useEffect, useLayoutEffect, useSyncExternalStore, type RefObject } from 'react';
import type { UiState } from '../builder/context';

/** `useLayoutEffect` in a browser, `useEffect` on a server, where React warns about the first and runs neither. */
export const useIsoLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;

const SIZES: Array<[UiState['size'], number]> = [
  ['xl', 1180],
  ['lg', 900],
  ['md', 640],
  ['sm', 0],
];

/**
 * Tells an editor its size as it changes. Its transitions start once the first
 * size is on the page (builder.css): it always renders at its widest first, and
 * measuring would otherwise slide its panels shut on a narrow screen. The size
 * can land late, since the store has no subscribers until passive effects run.
 */
export function useSize(root: RefObject<HTMLElement | null>, onSize: (size: UiState['size']) => void) {
  useIsoLayoutEffect(() => {
    const el = root.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let size: UiState['size'];
    const settle = () => {
      if (el.isConnected && el.querySelector<HTMLElement>('.kwwb')?.dataset.size !== size) return void requestAnimationFrame(settle);
      // Its styles first, without transitions.
      void el.offsetWidth;
      el.dataset.settled = '';
    };
    const ro = new ResizeObserver(([entry]) => {
      size = SIZES.find(([, min]) => entry.contentRect.width >= min)![0];
      onSize(size);
      requestAnimationFrame(settle);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [root]); // eslint-disable-line react-hooks/exhaustive-deps
}

const never = () => () => undefined;
const mac = () => /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');

/**
 * Whether the keys are a Mac's (⌘ rather than Ctrl), for labels. False on a
 * server and while hydrating, so the server's HTML matches, then the
 * browser's own.
 */
export function useMac(): boolean {
  return useSyncExternalStore(never, mac, () => false);
}

/** A viewport animation's length, or none under `prefers-reduced-motion`: CSS can't reach React Flow's pans and zooms. */
export const motion = (ms: number): number => (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 0 : ms);
