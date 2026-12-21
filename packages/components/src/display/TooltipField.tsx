import { forwardRef, useRef, useState } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { usePortalContainer, useT } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * TooltipField — an information icon whose content shows on hover, on
 * keyboard focus, and on a tap.
 *
 * The trigger was a `<span>` holding only an `aria-hidden` icon: not
 * focusable, with no name, and Radix's tooltip ignores touch — so keyboard,
 * screen-reader and phone users could not reach the content at all. It is
 * now a button named by the field's label; focus or a tap opens it, a second
 * tap or Escape closes it, and while open the content describes the button.
 */
export const TooltipField = /* @__PURE__ */ forwardRef<HTMLButtonElement, FieldComponentProps<void>>(
  function TooltipField({ field, children }, ref) {
    const portalContainer = usePortalContainer();
    const t = useT();
    const {
      label,
      content,
      side = 'top',
    } = field.props || {};

    const tooltipContent = content || label;
    const name = typeof label === 'string' && label ? label : t('ui.moreInfo', 'More information');

    const [open, setOpen] = useState(false);
    // Radix closes a tooltip when it is pressed and when it is clicked, so a
    // tap decides from whether it was open as the press began.
    const openAtPress = useRef<boolean | null>(null);

    return (
      <Tooltip.Provider delayDuration={200}>
        <Tooltip.Root open={open} onOpenChange={setOpen}>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              ref={ref}
              aria-label={children ? undefined : name}
              className={cn('kwf-tooltip-trigger inline-flex items-center gap-1 cursor-help', field.className)}
              style={field.style}
              onPointerDown={() => {
                openAtPress.current = open;
              }}
              onClick={(e) => {
                const wasOpen = openAtPress.current ?? open;
                openAtPress.current = null;
                // Keep Radix from closing what this click opens.
                e.preventDefault();
                setOpen(!wasOpen);
              }}
            >
              {children || (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="w-4 h-4 text-kwf-text-secondary"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3M12 17h.01" />
                </svg>
              )}
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal container={portalContainer}>
            <Tooltip.Content
              side={side as 'top' | 'right' | 'bottom' | 'left'}
              sideOffset={4}
              className="z-50 px-3 py-2 text-sm bg-kwf-text text-kwf-background rounded-kwf shadow-kwf-lg max-w-xs"
            >
              {tooltipContent}
              <Tooltip.Arrow className="fill-kwf-text" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>
    );
  }
);

export default TooltipField;

