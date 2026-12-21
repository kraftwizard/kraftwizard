import { useSanitizer, useRenderMode, type FieldComponentProps } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { htmlToText } from '../internal/html';
import { asContent } from '../internal/schemaNode';
import { useHydrated } from '../internal/useHydrated';

/**
 * HTMLField - renders raw HTML content.
 *
 * Secure by default: with no sanitizer configured this renders the content as
 * **escaped text**, not markup. To render real HTML, supply a sanitizer to
 * `KraftFormProvider`:
 *
 * ```tsx
 * import { sanitize } from '@kraftwizard/sanitize-dompurify';
 * <KraftForm schema={schema} sanitize={sanitize} />
 * ```
 *
 * This replaces an earlier regex "sanitizer" that stripped `<script>` tags and
 * quoted `on*=` handlers — trivially defeated by unquoted handlers, `<svg
 * onload>`, `javascript:` URLs and `<iframe srcdoc>`.
 *
 * The server and the hydrating client render the content as text, and the
 * sanitized HTML replaces it once the page is live. DOMPurify needs a DOM, so
 * on the server it sanitized to nothing, and React kept that empty markup
 * through hydration: in Next.js or Remix the field stayed blank for good.
 */
export function HTMLField({ field }: FieldComponentProps<void, 'html'>) {
  const { label, content = '' } = field.props ?? {};
  const sanitize = useSanitizer();
  const hydrated = useHydrated();
  const isDesign = useRenderMode().mode === 'design';

  return (
    <div className={cn('kwf-field kwf-html-field', field.props?.className, field.className)} style={field.style}>
      {/* A caption, not a <label>: there is no control for it to name. */}
      {asContent(label) ? <div className="kwf-label">{asContent(label)}</div> : null}
      {sanitize && hydrated ? (
        <div
          className="kwf-html-content"
          dangerouslySetInnerHTML={{ __html: sanitize(content) }}
        />
      ) : (
        // No sanitizer: still never inject markup, but show the *text* rather
        // than the literal tags. `<p>HTML content</p>` rendered verbatim read
        // as a broken field to anyone filling the form in.
        <>
          <div className="kwf-html-content">{htmlToText(content)}</div>
          {isDesign && !sanitize && (
            <p className="kwf-helper-text">
              Shown as plain text. Pass a <code>sanitize</code> function to render HTML.
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default HTMLField;
