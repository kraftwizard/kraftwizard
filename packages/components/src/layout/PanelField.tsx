import { forwardRef, useState } from 'react';
import * as Collapsible from '@radix-ui/react-collapsible';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useRenderMode, useRevealOnFailedSubmit, useT } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { Heading, levelOf } from '../internal/heading';
import { ChevronDownIcon } from '../internal/icons';

/**
 * PanelField — a titled group of fields, optionally collapsible.
 *
 * - `defaultOpen` is honoured. The open state was initialised to `true` and
 *   passed as Radix's controlled `open`, so every panel started open.
 * - Collapsed content stays mounted (hidden), and the panel opens itself
 *   after a failed submit when a field inside it has an error. A collapsed
 *   panel used to unmount its fields, so a required field inside it blocked
 *   the submit with no error visible anywhere.
 * - The title is a heading *containing* the toggle button (the accordion
 *   pattern); it was a heading inside a button, which is invalid.
 * - In the designer it is always open, with a plain heading: a panel set to
 *   start closed hid its fields from the canvas, where they could not be
 *   selected, and its toggle was a tab stop the canvas had no use for.
 */
export const PanelField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<void, 'panel'>>(
  function PanelField({ field, disabled, children }, ref) {
    const { label, collapsible = true, defaultOpen = true } = field.props || {};
    const [isOpen, setIsOpen] = useState(defaultOpen !== false);
    const { hasError } = useRevealOnFailedSubmit(field, () => setIsOpen(true));
    const isDesign = useRenderMode().mode === 'design';
    const t = useT();
    const level = levelOf(field.props?.headingLevel, 3);

    const panelClass = cn(
      'kwf-panel border border-kwf-border rounded-kwf bg-kwf-background shadow-kwf-sm',
      typeof field.props?.className === 'string' && field.props.className,
      field.className
    );

    if (!collapsible || isDesign) {
      return (
        <div ref={ref} className={panelClass} style={field.style} role="group" aria-label={label || undefined}>
          {label && (
            <div className="kwf-panel-header px-4 py-3 border-b border-kwf-border bg-kwf-surface rounded-t-kwf">
              <Heading level={level} className="text-base font-medium text-kwf-text">
                {label}
              </Heading>
            </div>
          )}
          <div className="kwf-panel-content p-4">{children}</div>
        </div>
      );
    }

    return (
      <Collapsible.Root open={isOpen} onOpenChange={setIsOpen} disabled={disabled}>
        <div ref={ref} className={panelClass} style={field.style} role="group" aria-label={label || undefined}>
          <Heading level={level} className="m-0">
            <Collapsible.Trigger asChild>
              <button
                type="button"
                className={cn(
                  'kwf-panel-header w-full flex items-center justify-between gap-2 px-4 py-3 border-b border-kwf-border bg-kwf-surface rounded-t-kwf text-start',
                  // Hover lives in the stylesheet (`.kwf-panel-header:hover`) so it
                  // follows the theme.
                  'transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-kwf-primary focus-visible:ring-inset',
                  !isOpen && 'border-b-0 rounded-kwf'
                )}
              >
                <span className="text-base font-medium text-kwf-text">{label}</span>
                <span className="flex items-center gap-2">
                  {!isOpen && hasError ? (
                    <span className="kwf-error-dot" role="img" aria-label={t('ui.containsErrors', 'Contains errors')} />
                  ) : null}
                  <ChevronDownIcon
                    className={cn('w-5 h-5 text-kwf-text-secondary transition-transform duration-200', isOpen && 'rotate-180')}
                  />
                </span>
              </button>
            </Collapsible.Trigger>
          </Heading>
          <Collapsible.Content forceMount className="kwf-panel-content p-4 data-[state=closed]:hidden">
            {children}
          </Collapsible.Content>
        </div>
      </Collapsible.Root>
    );
  }
);

export default PanelField;
