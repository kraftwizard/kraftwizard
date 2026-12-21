import { forwardRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { safeRel, safeUrl, useT } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { asContent } from '../internal/schemaNode';

/**
 * LinkField — a link in a form.
 *
 * The URL passes through `safeUrl`: it was rendered as written, so a schema
 * link to `javascript:alert(document.cookie)` ran script when clicked (React
 * 18 only warns). An unsafe URL renders the text without a link.
 */
export const LinkField = /* @__PURE__ */ forwardRef<HTMLAnchorElement, FieldComponentProps<void>>(
  function LinkField({ field }, ref) {
    const {
      label,
      href = '#',
      target = '_self',
      icon,
    } = field.props || {};
    const t = useT();
    // `noopener` is added exactly when the link opens a new tab or window.
    const rel = safeRel(target as string | undefined);
    const newContext = rel !== undefined;

    return (
      <a
        ref={ref}
        href={safeUrl(href as string | undefined)}
        target={target as string}
        rel={rel}
        className={cn(
          'kwf-link inline-flex items-center gap-1 text-kwf-primary hover:text-kwf-primary-hover underline-offset-2 hover:underline transition-colors',
          field.className
        )}
        style={field.style}
      >
        {icon ? (
          <span className="kwf-link-icon shrink-0" aria-hidden="true">
            {asContent(icon)}
          </span>
        ) : null}
        {label}
        {/* The icon was drawn and nothing said: a screen reader user found
            out about the new tab after it opened. */}
        {newContext && (
          <>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="w-3 h-3"
              aria-hidden="true"
            >
              <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" />
            </svg>
            <span className="sr-only"> ({t('ui.opensInNewTab', 'opens in a new tab')})</span>
          </>
        )}
      </a>
    );
  }
);

export default LinkField;

