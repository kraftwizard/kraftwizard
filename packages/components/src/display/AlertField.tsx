import { forwardRef, useState } from 'react';
import { useT, type FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';

const FOCUSABLE =
  'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Where focus goes when `node` is removed: the next control after it, else the one before. */
function focusAfterRemoving(node: HTMLElement) {
  const all = Array.from(node.ownerDocument.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !node.contains(el)
  );
  const next = all.find((el) => node.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
  const previous = [...all].reverse().find((el) => node.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING);
  (next ?? previous)?.focus();
}

/**
 * AlertField Component
 * Display alerts/notifications in forms
 */
export const AlertField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<void, 'alert'>>(
  function AlertField({ field }, ref) {
    const {
      label,
      content,
      alertType = 'info',
      dismissible = false,
    } = field.props || {};

    // A title and a message are two different things. This used to render
    // `label || content`, so any alert with a title silently dropped its
    // message — the ISO 8199 formula and the reverse-charge guidance in the
    // demo examples never appeared, although the PDF export printed them.
    // When only one is set it is shown as the body.
    const title = label && content ? label : undefined;
    const body = content || label;

    const typeStyles = {
      info: {
        bg: 'bg-kwf-info/10',
        border: 'border-kwf-info',
        text: 'text-kwf-info-text',
        icon: (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4M12 8h.01" />
          </svg>
        ),
      },
      success: {
        bg: 'bg-kwf-success/10',
        border: 'border-kwf-success',
        text: 'text-kwf-success-text',
        icon: (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
            <path d="M22 11.08V12a10 10 0 11-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
        ),
      },
      warning: {
        bg: 'bg-kwf-warning/10',
        border: 'border-kwf-warning',
        text: 'text-kwf-warning-text',
        icon: (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        ),
      },
      error: {
        bg: 'bg-kwf-error/10',
        border: 'border-kwf-error',
        text: 'text-kwf-error-text',
        icon: (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
        ),
      },
    };

    const type = (alertType in typeStyles ? alertType : 'info') as keyof typeof typeStyles;
    const style = typeStyles[type];
    const t = useT();
    const typeName = {
      info: t('ui.alertInfo', 'Information'),
      success: t('ui.alertSuccess', 'Success'),
      warning: t('ui.alertWarning', 'Warning'),
      error: t('ui.alertError', 'Error'),
    }[type];

    const [dismissed, setDismissed] = useState(false);

    if (dismissed) return null;

    // `role="alert"` is announced at once, interrupting, every time it
    // mounts; a form opening on an info note or a step showing a success
    // message talked over the user. Only warnings and errors interrupt; the
    // rest are polite. The type was colour and an unlabelled icon alone, so
    // it is said too.
    return (
      <div
        ref={ref}
        role={type === 'error' || type === 'warning' ? 'alert' : 'status'}
        className={cn(
          'kwf-alert flex items-start gap-3 p-4 border rounded-kwf',
          style.bg,
          style.border,
          field.className
        )}
        style={field.style}
      >
        <span className={style.text} aria-hidden="true">{style.icon}</span>
        <div className={cn('flex-1 min-w-0 text-sm', style.text)}>
          <span className="sr-only">{typeName}: </span>
          {title && <p className="kwf-alert-title font-semibold">{title}</p>}
          {body && <p className={cn('kwf-alert-body', title && 'mt-1')}>{body}</p>}
        </div>
        {dismissible && (
          <button
            type="button"
            onClick={(e) => {
              // Removing the focused button left focus on <body>.
              const alert = e.currentTarget.closest<HTMLElement>('.kwf-alert');
              if (alert) focusAfterRemoving(alert);
              setDismissed(true);
            }}
            aria-label={t('ui.dismiss', 'Dismiss')}
            className={cn(
              'kwf-alert-dismiss shrink-0 rounded-kwf p-0.5',
              style.text
            )}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="w-4 h-4"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>
    );
  }
);

export default AlertField;

