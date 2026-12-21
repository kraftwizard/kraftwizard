import createDOMPurify from 'dompurify';

/**
 * @kraftwizard/sanitize-dompurify
 *
 * KraftWizard's HTML-rendering fields (`html`, `staticText`) render escaped text
 * unless a sanitizer is supplied — secure by default, and no cost for the
 * forms that never render markup. Pass {@link sanitize} to
 * `KraftFormProvider` to opt into real HTML:
 *
 * ```tsx
 * import { sanitize } from '@kraftwizard/sanitize-dompurify';
 *
 * <KraftForm schema={schema} sanitize={sanitize} />
 * ```
 */

/** Tags allowed by the default profile. Deliberately narrow. */
const ALLOWED_TAGS = [
  'a', 'b', 'blockquote', 'br', 'code', 'div', 'em', 'h1', 'h2', 'h3', 'h4',
  'h5', 'h6', 'hr', 'i', 'li', 'ol', 'p', 'pre', 's', 'small', 'span',
  'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'u',
  'ul',
];

// No `class`: the shipped stylesheet's utilities (`fixed inset-0 z-50`) would let
// sanitized markup draw over the host page.
const ALLOWED_ATTR = ['href', 'title', 'target', 'rel', 'colspan', 'rowspan'];

export interface SanitizeOptions {
  /** Replace the allowed tag list entirely. */
  allowedTags?: string[];
  /** Replace the allowed attribute list entirely. */
  allowedAttributes?: string[];
  /**
   * Permit `<img>`. Off by default: an image URL is an outbound request that
   * leaks the viewer's IP and can be used for tracking.
   */
  allowImages?: boolean;
}

/**
 * DOMPurify needs a DOM. In the browser it uses `window`; on the server there
 * is none, so sanitizing returns empty rather than silently passing markup
 * through unsanitized.
 */
function getPurifier(): ReturnType<typeof createDOMPurify> | null {
  if (typeof window === 'undefined') return null;
  const purify = createDOMPurify(window);
  // A link with a target opens a new browsing context, and `rel="opener"`
  // — which a schema can supply, `target` and `rel` both being allowed —
  // hands that page `window.opener`, so it can send this tab to a lookalike
  // of the host app. Whatever `rel` said, such a link gets `noopener
  // noreferrer`, as the built-in rich-text sanitizer already did.
  purify.addHook('afterSanitizeAttributes', (node) => {
    if (node instanceof window.Element && node.hasAttribute('target')) {
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
  return purify;
}

let cached: ReturnType<typeof createDOMPurify> | null | undefined;

function purifier() {
  if (cached === undefined) cached = getPurifier();
  return cached;
}

/**
 * Sanitize an HTML string.
 *
 * Returns `''` when there is no DOM (server-side render), because emitting
 * unsanitized markup would be worse than emitting nothing. KraftWizard's HTML
 * fields therefore render their text on the server and while hydrating, and
 * switch to the sanitized HTML once the page is live in the browser.
 */
export function sanitize(html: string): string {
  const purify = purifier();
  if (!purify) return '';

  return purify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    // Strip anything that could execute or navigate to a scheme we do not want.
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input'],
    FORBID_ATTR: ['style', 'srcdoc', 'formaction'],
    ALLOW_DATA_ATTR: false,
  }) as unknown as string;
}

/** Build a sanitizer with a custom profile. */
export function createSanitizer(options: SanitizeOptions = {}) {
  const tags = options.allowedTags ?? [
    ...ALLOWED_TAGS,
    ...(options.allowImages ? ['img'] : []),
  ];
  const attrs = options.allowedAttributes ?? [
    ...ALLOWED_ATTR,
    ...(options.allowImages ? ['src', 'alt', 'width', 'height'] : []),
  ];

  return (html: string): string => {
    const purify = purifier();
    if (!purify) return '';

    return purify.sanitize(html, {
      ALLOWED_TAGS: tags,
      ALLOWED_ATTR: attrs,
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input'],
      FORBID_ATTR: ['style', 'srcdoc', 'formaction'],
      ALLOW_DATA_ATTR: false,
    }) as unknown as string;
  };
}

export default sanitize;
