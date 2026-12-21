import { forwardRef } from 'react';
import { useSanitizer, type FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { htmlToText } from '../internal/html';
import { asContent } from '../internal/schemaNode';
import { useHydrated } from '../internal/useHydrated';

/**
 * StaticTextField Component
 * Display static text/HTML content in forms
 *
 * Secure by default, on the same terms as {@link HTMLField}: with `html: true`
 * but no sanitizer configured on `KraftFormProvider`, the content renders as
 * escaped text rather than markup. Opt in with `@kraftwizard/sanitize-dompurify`.
 * As there, the server renders the text and the HTML follows hydration.
 */
export const StaticTextField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<void, 'staticText'>>(
  function StaticTextField({ field }, ref) {
    const { content, label, html = false, bold = false } = field.props || {};
    // Text, a number or an element; an object from JSON draws nothing.
    const text = asContent(content) || asContent(label);
    const sanitize = useSanitizer();
    const hydrated = useHydrated();

    const className = cn(
      'kwf-static-text text-kwf-text',
      bold && 'font-semibold',
      field.className
    );

    if (html && typeof text === 'string' && sanitize && hydrated) {
      return (
        <div
          ref={ref}
          className={cn(className, 'kwf-html-content')}
          style={field.style}
          dangerouslySetInnerHTML={{ __html: sanitize(text) }}
        />
      );
    }

    return (
      <div ref={ref} className={className} style={field.style}>
        {/* HTML requested but no sanitizer: show its text, never raw tags. */}
        {html && typeof text === 'string' ? htmlToText(text) : text}
      </div>
    );
  }
);

export default StaticTextField;
