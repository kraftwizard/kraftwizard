import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { PortalContainerProvider, useRenderMode, useRevealOnFailedSubmit, useT, usePortalContainer } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { CloseIcon } from '../internal/icons';
import { useRadixNonce } from '../internal/styleNonce';

/**
 * ModalField — fields inside a dialog, opened by a trigger button
 * (`triggerLabel`) or open on load (`defaultOpen`).
 *
 * Built on Radix Dialog (portal, focus trap, focus restore, scroll lock).
 *
 * - After a failed submit it opens itself when a field inside has an error,
 *   and its trigger shows an error mark. Content of a closed dialog is not
 *   mounted, so such an error used to be invisible.
 * - In the designer the content is shown inline, so its fields can be
 *   selected and edited; a closed dialog left them unreachable.
 */
export function ModalField({ field, children }: FieldComponentProps<void, 'modal'>) {
  const {
    title,
    description,
    triggerLabel,
    defaultOpen = false,
    size = 'md',
    showCloseButton = true,
    closeOnOverlayClick = true,
    closeOnEscape = true,
  } = field.props ?? {};
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const isDesign = useRenderMode().mode === 'design';
  const t = useT();
  const portalContainer = usePortalContainer();
  useRadixNonce();
  // Popups of fields inside the dialog render into it: outside, the dialog
  // took a press on one for a press outside — and closed — and kept focus
  // from it.
  const [popupNode, setPopupNode] = useState<HTMLDivElement | null>(null);
  const { hasError } = useRevealOnFailedSubmit(field, () => setOpen(true));

  const extraClass = typeof field.props?.className === 'string' ? field.props.className : undefined;

  if (isDesign) {
    return (
      <div className={cn('kwf-modal-design', extraClass, field.className)} style={field.style}>
        <div className="kwf-modal-header">
          <span className="kwf-modal-title">{title || triggerLabel || t('ui.dialog', 'Dialog')}</span>
        </div>
        {description ? <p className="kwf-modal-description">{description}</p> : null}
        <div className="kwf-modal-content">{children}</div>
      </div>
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {triggerLabel ? (
        <Dialog.Trigger className="kwf-modal-trigger kwf-button kwf-button-md kwf-button-secondary gap-2">
          {triggerLabel}
          {hasError && !open ? <span className="kwf-error-dot" role="img" aria-label={t('ui.containsErrors', 'Contains errors')} /> : null}
        </Dialog.Trigger>
      ) : null}

      <Dialog.Portal container={portalContainer}>
        {/* The dialog is the overlay's child, which is what centres it: the
            overlay is the fixed, full-viewport box. As siblings (Radix's
            default) the dialog sat in normal flow at the end of the form,
            often below the fold, painted under its own overlay — users saw
            a grey screen and every click closed it. This is Radix's
            "scrollable overlay" arrangement, so a dialog taller than the
            screen scrolls with the overlay. */}
        <Dialog.Overlay className="kwf-modal-overlay">
          <Dialog.Content
            className={cn('kwf-modal', `kwf-modal-${size}`, extraClass, field.className)}
            style={field.style}
            // Without a description Radix warns unless this is explicitly unset.
            {...(description ? {} : { 'aria-describedby': undefined })}
            onPointerDownOutside={(e) => {
              if (!closeOnOverlayClick) e.preventDefault();
            }}
            onEscapeKeyDown={(e) => {
              if (!closeOnEscape) e.preventDefault();
            }}
          >
            <div className="kwf-modal-header">
              {/* Radix requires a title for the dialog's accessible name. */}
              <Dialog.Title className="kwf-modal-title">{title || triggerLabel || 'Dialog'}</Dialog.Title>
              {/* With every way out switched off the dialog was a keyboard
                  trap (WCAG 2.1.2): the close button stays then. */}
              {showCloseButton || (!closeOnEscape && !closeOnOverlayClick) ? (
                <Dialog.Close className="kwf-modal-close" aria-label={t('ui.close', 'Close')}>
                  <CloseIcon className="w-4 h-4" />
                </Dialog.Close>
              ) : null}
            </div>
            {description ? <Dialog.Description className="kwf-modal-description">{description}</Dialog.Description> : null}
            <div className="kwf-modal-content">
              <PortalContainerProvider node={popupNode}>{children}</PortalContainerProvider>
            </div>
            <div ref={setPopupNode} />
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default ModalField;
