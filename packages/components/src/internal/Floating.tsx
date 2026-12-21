import React, { forwardRef, useState, type RefObject } from 'react';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';
import { createPortal } from 'react-dom';
import { usePortalContainer } from '@kraftwizard/forms-core';

interface FloatingProps extends React.HTMLAttributes<HTMLDivElement> {
  /** The control the popup belongs to, which it opens below (or above). */
  anchor: RefObject<HTMLElement | null>;
  /** Room the popup wants below the anchor before it opens above instead. */
  preferredHeight?: number;
  /** Take the anchor's width (a list), or size to the content (a picker). */
  matchWidth?: boolean;
}

const GAP = 4;

/**
 * A popup placed against its control from outside the form's layout.
 *
 * The suggestion lists of the multi-select, autocomplete and tags fields and
 * the colour picker were positioned inside the field, so a repeater item or a
 * modal — which hide their overflow — cut them off. This portals the popup
 * into the form's portal container (so it keeps the form's theme) and fixes it
 * to the viewport under the anchor, at the anchor's width, following scrolling
 * and resizing; it opens above when there is no room below.
 *
 * Code that closes the popup on a click outside the field must treat a click
 * on this element as inside: it is no longer a descendant of the field.
 */
export const Floating = /* @__PURE__ */ forwardRef<HTMLDivElement, FloatingProps>(function Floating(
  { anchor, preferredHeight = 240, matchWidth = true, style, children, ...rest },
  ref
) {
  const container = usePortalContainer();
  const [box, setBox] = useState<{ top?: number; bottom?: number; left: number; width?: number } | null>(null);

  useIsomorphicLayoutEffect(() => {
    const place = () => {
      const target = anchor.current;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const viewport = window.innerHeight || document.documentElement.clientHeight;
      const above = viewport - rect.bottom < preferredHeight && rect.top > viewport - rect.bottom;
      const width = matchWidth ? rect.width : undefined;
      setBox(
        above
          ? { bottom: viewport - rect.top + GAP, left: rect.left, width }
          : { top: rect.bottom + GAP, left: rect.left, width }
      );
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [anchor, preferredHeight, matchWidth]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={ref}
      {...rest}
      style={{ position: 'fixed', zIndex: 60, ...box, ...style }}
    >
      {children}
    </div>,
    container ?? document.body
  );
});
