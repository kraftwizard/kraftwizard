import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** The z-index of the designer's overlays, from `<FormBuilder zIndex>`. */
export const LayerZContext = createContext(100000);

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const never = () => () => undefined;

/**
 * Renders its children at the end of `<body>`, in a box of their own: the
 * designer's dialogs, Code panel, Preview and drag overlay.
 *
 * They were `position: fixed` where the designer is, so a host header with
 * a z-index above the designer's covered them, and a host ancestor with a
 * `transform` or `filter` pinned them to itself rather than the viewport.
 * The box takes the theme, direction and language of the designer it opens
 * from, and its z-index (`zIndex` on `<FormBuilder>`) is what the host's own
 * layers compete with.
 */
export function Layer({ children }: { children: ReactNode }) {
  const z = useContext(LayerZContext);
  const anchor = useRef<HTMLSpanElement>(null);
  const [box] = useState(() => (typeof document === 'undefined' ? null : document.createElement('div')));
  // No portal on the server, nor while hydrating what it rendered: the
  // server renderer has none, and the server's HTML has no layer.
  const client = useSyncExternalStore(never, () => true, () => false);

  useIsomorphicLayoutEffect(() => {
    if (!box) return;
    box.className = 'kwf-builder-layer';
    document.body.appendChild(box);
    return () => box.remove();
  }, [box]);

  // Kept in step with the designer on each render: its theme can change
  // while a panel is open.
  useIsomorphicLayoutEffect(() => {
    if (!box) return;
    const from = anchor.current?.closest('[data-kwfb-theme]');
    for (const name of ['data-kwfb-theme', 'dir', 'lang']) {
      const value = from?.getAttribute(name);
      if (value) box.setAttribute(name, value);
      else box.removeAttribute(name);
    }
    box.style.zIndex = String(z);
  });

  return (
    <>
      <span ref={anchor} hidden />
      {client && box && createPortal(children, box)}
    </>
  );
}
