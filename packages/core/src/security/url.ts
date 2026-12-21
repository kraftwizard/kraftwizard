/**
 * URL safety.
 *
 * Schema JSON is data, and it can arrive from a database, an API, or a form
 * a user built. Any URL it carries reaches an `href` or `window.location`, so
 * `javascript:` and `data:` URLs must never survive.
 */

/** Schemes permitted by default. */
export const DEFAULT_URL_SCHEMES = ['http', 'https', 'mailto', 'tel'] as const;

export interface SafeUrlOptions {
  /** Permitted URL schemes, without the trailing colon. */
  schemes?: readonly string[];
  /** When set, the URL's host must appear in this list. */
  hosts?: readonly string[];
}

/**
 * What a relative URL resolves against: the document's base, as the browser
 * resolves a link or a `fetch`. Without a page (server rendering, tests) a
 * placeholder no host list contains.
 */
function baseUrl(): string {
  const doc = (globalThis as { document?: { baseURI?: string } }).document;
  const location = (globalThis as { location?: { href?: string } }).location;
  return doc?.baseURI || location?.href || 'https://placeholder.invalid/';
}

/**
 * Return the URL if it is safe to navigate to, otherwise `undefined`.
 *
 * Relative URLs (`/about`, `./next`, `#section`) are allowed through — they
 * cannot carry a scheme, so they cannot be `javascript:`. With `hosts`, a
 * relative URL must resolve to a listed host like any other: it reaches the
 * page's own host, which is allowed only if that host is listed.
 *
 * Every URL is resolved the way the browser will resolve it before anything
 * is checked, and the checks read the result. Deciding from the text was what
 * let `\\evil.example` through: it has no scheme, so it was returned as a
 * relative path — but browsers read `\` as `/` in http(s) URLs, and it
 * resolves to https://evil.example/. With one host allowlisted for `callApi`,
 * a hostile schema could post everything a user typed to any origin.
 */
export function safeUrl(
  raw: string | undefined | null,
  options: SafeUrlOptions = {}
): string | undefined {
  // Only text is a URL: a number or object from JSON is none (it threw).
  if (typeof raw !== 'string' || !raw) return undefined;

  // Browsers remove ASCII tabs and newlines anywhere in a URL (and trim
  // control characters and spaces at the ends) before parsing it, so
  // `java\tscript:alert(1)` navigates as `javascript:`. Checked as written it
  // looked scheme-less, was treated as relative, and passed. Normalise the
  // way the browser will, then check.
  // eslint-disable-next-line no-control-regex -- matching control characters is the point
  const value = raw.replace(/[\t\n\r]/g, '').replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, '');
  if (!value) return undefined;
  // eslint-disable-next-line no-control-regex -- reject any control character left inside
  if (/[\u0000-\u001F\u007F]/.test(value)) return undefined;
  // `\` is `/` to a browser in an http(s) URL, so `/\evil.example` and
  // `\\evil.example` name another host while reading as paths. No URL a
  // schema legitimately carries needs one.
  if (value.includes('\\')) return undefined;

  const { schemes = DEFAULT_URL_SCHEMES, hosts } = options;

  let parsed: URL;
  try {
    parsed = new URL(value, baseUrl());
  } catch {
    return undefined;
  }

  // A path-relative URL keeps the page's own scheme and host, so it cannot be
  // `javascript:` or reach anywhere else. One with a scheme, or a
  // scheme-relative `//host`, is checked on what it resolved to.
  const isPathRelative = !/^[a-z][a-z0-9+.-]*:/i.test(value) && !value.startsWith('//');
  if (!isPathRelative) {
    const scheme = parsed.protocol.replace(/:$/, '').toLowerCase();
    if (!schemes.includes(scheme)) return undefined;
  }

  if (hosts && hosts.length > 0 && !hosts.includes(parsed.hostname)) {
    return undefined;
  }

  return value;
}

/** Targets that stay in this page's own browsing contexts. */
const SAME_CONTEXT_TARGETS = ['', '_self', '_parent', '_top'];

const opensNewContext = (target?: string) =>
  target !== undefined && !SAME_CONTEXT_TARGETS.includes(target.toLowerCase());

/**
 * `rel` for a link, hardened when it targets a new browsing context.
 * Without `noopener`, the opened page can reach back via `window.opener`.
 * A named target (`target="help"`) opens a new context too, the first time;
 * only `_blank` was hardened. Without a `rel` given, the result is
 * `undefined` exactly when the link stays in this page.
 */
export function safeRel(target?: string, rel?: string): string | undefined {
  if (!opensNewContext(target)) return rel;
  const parts = new Set((rel ?? '').split(/\s+/).filter(Boolean));
  parts.add('noopener');
  parts.add('noreferrer');
  return Array.from(parts).join(' ');
}

/**
 * An image source safe to render: http(s), relative, or an inline raster
 * `data:image/*` URL (the image field's upload path). Never `javascript:`,
 * and never a `data:` URL of any other type — `data:text/html` in an `<img>`
 * is inert, but the same value copied into a link is not. Nor an SVG data
 * URL: inert in an `<img>`, it runs script when opened as a document (a new
 * tab, an `<object>`), and this is exported as a general "safe image" check.
 */
export function safeImageSrc(raw: string | undefined | null): string | undefined {
  if (typeof raw === 'string' && /^\s*data:image\/(png|jpe?g|gif|webp|avif|bmp);/i.test(raw)) {
    return raw.trim();
  }
  return safeUrl(raw, { schemes: ['http', 'https'] });
}
