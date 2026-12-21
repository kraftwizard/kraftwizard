import { safeImageSrc, safeUrl } from '@kraftwizard/forms-core';

/** Tags the rich text editor can produce, and the attributes each may keep. */
const ALLOWED: Record<string, string[]> = {
  b: [], strong: [], i: [], em: [], u: [], s: [], strike: [],
  p: [], div: [], br: [], span: [],
  h1: [], h2: [], h3: [], h4: [],
  ul: [], ol: [], li: [],
  blockquote: [], pre: [], code: [],
  a: ['href', 'title'],
  img: ['src', 'alt', 'width', 'height'],
};

/**
 * Keep only the markup a rich text value legitimately contains.
 *
 * The editor wrote its stored value straight into `innerHTML`, and pasted
 * HTML kept every attribute — so a value containing
 * `<img src=x onerror=…>` ran script when the form was opened again (stored
 * XSS). An app-provided sanitizer (e.g. `@kraftwizard/sanitize-dompurify`) is
 * used when configured; this allow-list is the safe default when it is not.
 * It runs on an inert `DOMParser` document, so nothing loads or executes
 * while cleaning.
 */
export function sanitizeRichText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') return html.replace(/<[^>]*>/g, '');
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');

  const clean = (node: Node): void => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;
      const tag = el.tagName.toLowerCase();
      const allowed = ALLOWED[tag];
      if (!allowed) {
        // Unknown or dangerous element: drop scripts/styles wholesale, keep
        // the text of anything else.
        if (['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript'].includes(tag)) {
          el.remove();
        } else {
          clean(el);
          el.replaceWith(...Array.from(el.childNodes));
        }
        continue;
      }
      for (const attr of Array.from(el.attributes)) {
        if (!allowed.includes(attr.name.toLowerCase())) el.removeAttribute(attr.name);
      }
      if (tag === 'a') {
        const href = safeUrl(el.getAttribute('href'));
        if (href) {
          el.setAttribute('href', href);
          el.setAttribute('rel', 'noopener noreferrer');
        } else el.removeAttribute('href');
      }
      if (tag === 'img') {
        const src = safeImageSrc(el.getAttribute('src'));
        if (src) el.setAttribute('src', src);
        else {
          el.remove();
          continue;
        }
      }
      clean(el);
    }
  };

  clean(doc.body);
  return doc.body.innerHTML;
}
