import type { FocusEvent } from 'react';

/**
 * A popup trigger's `onBlur` that ignores focus moving into its own popup.
 *
 * Opening a select, date or time popup moves focus from the trigger into the
 * popup, which blurred the field: it was marked touched while the user was
 * still choosing, so "Required" appeared mid-choice and stayed after a valid
 * pick until the next check. The popup is the element the trigger's
 * `aria-controls` names, which Radix sets on every trigger. Focus leaving
 * for anywhere else blurs the field as before.
 */
export function blurOutsidePopup(onBlur: (() => void) | undefined) {
  return (event: FocusEvent<HTMLElement>) => {
    const next = event.relatedTarget as Node | null;
    const popupId = event.currentTarget.getAttribute('aria-controls');
    const popup = popupId ? event.currentTarget.ownerDocument.getElementById(popupId) : null;
    if (next && popup?.contains(next)) return;
    onBlur?.();
  };
}
