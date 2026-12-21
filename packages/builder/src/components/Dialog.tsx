import React, { useId, useRef } from 'react';
import { cn } from '../utils';
import { useModal } from './useModal';
import { Layer } from './Layer';
import { useT } from '../i18n';

/**
 * The builder's modal dialog.
 *
 * One implementation for every dialog in the designer. The JSON import/export
 * dialog had no dialog semantics at all and the Clear button used the
 * browser's `confirm()` — unstyled, blocking, and out of place in a product
 * people pay for. This handles what each call site was skipping:
 *
 * - `role="dialog"` (or `alertdialog`) with `aria-modal`, labelled and
 *   described by its own title and body;
 * - focus moves into the dialog on open, stays there on Tab, and returns to
 *   whatever opened it on close;
 * - Escape and a backdrop click both dismiss.
 */
export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  /** Stable id for the title, for callers and tests that reference it. */
  titleId?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  /** `alertdialog` for confirmations that interrupt; `dialog` otherwise. */
  role?: 'dialog' | 'alertdialog';
  /** Element to focus on open; defaults to the first focusable element. */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  className?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  titleId,
  children,
  footer,
  role = 'dialog',
  initialFocusRef,
  className,
}: DialogProps) {
  const generated = useId();
  const labelId = titleId ?? `${generated}-title`;
  const bodyId = `${generated}-body`;
  const panelRef = useRef<HTMLDivElement>(null);

  const onKeyDown = useModal(open, panelRef, onClose, initialFocusRef);

  if (!open) return null;

  return (
    <Layer>
      <div
        className="kwf-dialog-backdrop"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          ref={panelRef}
          // Focused by a click on its background, so Escape still closes it.
          tabIndex={-1}
          onKeyDown={onKeyDown}
          role={role}
          aria-modal="true"
          aria-labelledby={labelId}
          aria-describedby={children ? bodyId : undefined}
          className={cn('kwf-dialog', className)}
        >
          <h2 id={labelId} className="kwf-dialog-title">
            {title}
          </h2>
          {children && (
            <div id={bodyId} className="kwf-dialog-body">
              {children}
            </div>
          )}
          {footer && <div className="kwf-dialog-footer">{footer}</div>}
        </div>
      </div>
    </Layer>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: React.ReactNode;
  children?: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** Styles the confirm button as destructive. */
  destructive?: boolean;
  titleId?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * A yes/no confirmation. Focus starts on Cancel: the safe choice should be
 * the one a stray Enter picks.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel,
  destructive = false,
  titleId,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const t = useT();
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      role="alertdialog"
      title={title}
      titleId={titleId}
      initialFocusRef={cancelRef}
      className="max-w-sm"
      footer={
        <>
          <button ref={cancelRef} type="button" onClick={onCancel} className="kwf-dialog-btn">
            {cancelLabel ?? t('dialog.cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={cn('kwf-dialog-btn', destructive ? 'kwf-dialog-btn--danger' : 'kwf-dialog-btn--primary')}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

export default Dialog;
