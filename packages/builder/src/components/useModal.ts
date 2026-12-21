import { useEffect, useLayoutEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';

export const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal focus for a panel while `open`: focus moves in, Tab stays inside,
 * Escape closes, and focus goes back to whatever opened it.
 *
 * Shared by the dialogs and the full-screen Code and Preview panels. The Code
 * panel never moved focus in or kept it there, and Preview had neither, nor a
 * way back to the button that opened it.
 *
 * `onClose` is read through a ref. The Dialog's effect depended on it, so a
 * caller passing an inline function re-ran the effect on every render —
 * refocusing the first control on each keystroke typed in the dialog.
 *
 * Escape is handled after the panel's own content (bubbling, not capturing):
 * an open popup inside — a select's list in the preview — closes first and
 * marks the key handled, rather than the whole panel closing under it. It
 * is handled on the panel, through the `onKeyDown` this returns, and goes no
 * further: on the document it reached the host's handlers too, so Escape
 * closed the host dialog the designer was in along with the designer's own.
 */
export function useModal(
  open: boolean,
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  initialFocusRef?: RefObject<HTMLElement | null>
): (e: ReactKeyboardEvent) => void {
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const target = initialFocusRef?.current ?? panel?.querySelector<HTMLElement>(FOCUSABLE) ?? panel;
    target?.focus();

    const trapTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !panel) return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', trapTab, true);
    return () => {
      document.removeEventListener('keydown', trapTab, true);
      opener?.focus?.();
    };
  }, [open, panelRef, initialFocusRef]);

  return (e) => {
    if (e.key !== 'Escape' || e.isDefaultPrevented()) return;
    e.preventDefault();
    e.stopPropagation();
    onCloseRef.current();
  };
}
