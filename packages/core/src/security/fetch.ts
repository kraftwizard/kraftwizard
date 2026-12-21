import { safeUrl } from './url';

/**
 * Fetching what a schema names: remote options (`optionsUrl`) and embedded
 * forms (`formUrl`).
 *
 * Both were fetched from any http(s) host as soon as the form rendered, unlike
 * `callApi`, which needs its host allowlisted. A schema could so track every
 * viewer, reach an intranet address from their browser, and fill a form with
 * a third party's content. Now a URL on the page's own origin is fetched, and
 * one on another host only when the form allows that host
 * (`allowedApiHosts`, the list `callApi` uses).
 *
 * A host can supply its own `fetcher` (headers, credentials, a cache of its
 * own) — there was no way to load options from an authenticated endpoint —
 * and set how long a response is reused (`fetchCacheTtl`); the cache never
 * expired.
 */

/** Loads a URL a schema names and returns its parsed JSON. */
export type SchemaFetcher = (url: string) => Promise<unknown>;

export const defaultSchemaFetcher: SchemaFetcher = (url) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return res.json() as Promise<unknown>;
  });

/** Five minutes. */
export const DEFAULT_FETCH_CACHE_TTL = 5 * 60 * 1000;

/**
 * Whether an allowlist admits a URL. An entry is a hostname
 * (`api.example.com`, any path on it) or a URL
 * (`https://api.example.com/forms/`, only paths under it) — a hostname alone
 * opened every endpoint of a broad API gateway.
 *
 * A URL entry is parsed and compared by parts: the origin exactly, then the
 * path at a `/`. Compared as text, `https://api.example.com` admitted
 * `https://api.example.com.evil.net` and `https://api.example.com@evil.net`,
 * and `https://api.example.com/forms` admitted `/forms-admin`.
 */
export function allowedByList(url: URL, list: readonly string[]): boolean {
  return list.some((entry) => (entry.includes('/') ? underUrl(url, entry) : url.hostname === entry.toLowerCase()));
}

function underUrl(url: URL, entry: string): boolean {
  let base: URL;
  try {
    base = new URL(entry);
  } catch {
    return false;
  }
  if (url.origin !== base.origin || base.origin === 'null') return false;
  // A query in the entry admits that query only.
  if (base.search && url.search !== base.search) return false;
  const path = base.pathname.endsWith('/') ? base.pathname : `${base.pathname}/`;
  return url.pathname === base.pathname || url.pathname.startsWith(path);
}

export type SchemaUrlCheck = { url: string; refused?: undefined } | { url?: undefined; refused?: string };

/**
 * Whether a URL from a schema may be fetched: on the page's origin always,
 * on another host only when `allowedHosts` names it.
 */
export function checkSchemaUrl(raw: unknown, allowedHosts: readonly string[]): SchemaUrlCheck {
  if (typeof raw !== 'string' || !raw.trim()) return {};
  const url = safeUrl(raw.trim(), { schemes: ['http', 'https'] });
  if (!url) return { refused: 'That address cannot be loaded.' };
  const page = typeof window === 'undefined' ? undefined : window.location;
  let parsed: URL;
  try {
    parsed = new URL(url, page?.href ?? 'http://localhost/');
  } catch {
    return { refused: 'That address cannot be loaded.' };
  }
  const relative = !/^[a-z][a-z0-9+.-]*:/i.test(url) && !url.startsWith('//');
  if ((page && parsed.host === page.host) || (!page && relative)) return { url };
  if (allowedByList(parsed, allowedHosts)) return { url };
  return { refused: `Loading from ${parsed.hostname} is not allowed for this form. Add it to allowedApiHosts.` };
}

/** A fetch for one form: its host policy, its fetcher and its cache. */
export interface SchemaFetch {
  check: (raw: unknown) => SchemaUrlCheck;
  /** The JSON at a URL `check` passed, shared while it is fresh. */
  json: (url: string) => Promise<unknown>;
}

export function createSchemaFetch(options: {
  allowedHosts: () => readonly string[];
  fetcher: () => SchemaFetcher | undefined;
  ttl: () => number | undefined;
}): SchemaFetch {
  const cache = new Map<string, { at: number; request: Promise<unknown> }>();
  return {
    check: (raw) => checkSchemaUrl(raw, options.allowedHosts()),
    json: (url) => {
      const ttl = options.ttl() ?? DEFAULT_FETCH_CACHE_TTL;
      const hit = cache.get(url);
      if (hit && Date.now() - hit.at < ttl) return hit.request;
      const request = (options.fetcher() ?? defaultSchemaFetcher)(url);
      cache.set(url, { at: Date.now(), request });
      // A failure is not kept: the next render asks again.
      request.catch(() => {
        if (cache.get(url)?.request === request) cache.delete(url);
      });
      return request;
    },
  };
}
