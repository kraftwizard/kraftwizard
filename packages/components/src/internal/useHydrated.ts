import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * `false` while rendering on the server and while hydrating that markup;
 * `true` afterwards, and from the first render of a page that was never
 * server-rendered.
 *
 * For output that only the browser can produce, such as HTML sanitized with
 * DOMPurify: render the server's version until hydration is done, then
 * switch, rather than hydrating different markup (React keeps the server's
 * and only logs a mismatch).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}
