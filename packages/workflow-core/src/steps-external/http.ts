/**
 * `http.request`: any HTTP API. Values are encoded for where they
 * land, private addresses are refused on every hop,
 * responses are classified for retries, and a 200 can fail on what
 * its body says (`errorWhen`).
 */
import { FatalError, LimitError, RetryableError } from '../runtime/errors';
import type { Connection, StepContext, StepHandler } from '../runtime/types';
import { guardUrl, type GuardOptions } from './guard';
import { pinnedFetch } from './pinned';
import { bodyError, parseErrorCheck } from '../steps/error-check';

/** A `fetch`-shaped function, so a host or test can supply its own. */
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Options for the steps that make HTTP calls: the request guard, the
 * `fetch` to use, and response and redirect limits.
 */
export interface HttpOptions extends GuardOptions {
  /**
   * Your own fetch. The default resolves each name and connects only to an
   * address the guard allows; with your own, the guard checks the URL
   * (and `resolveHost`'s answer) first, and pinning the connection is yours.
   */
  fetch?: FetchLike;
  /** Largest response body read. Default 10 MB. */
  maxResponseBytes?: number;
  /** Redirects followed, each guarded. Default 5. */
  maxRedirects?: number;
}

const text = (v: unknown) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const json = (v: unknown) => JSON.stringify(v ?? null) ?? 'null';

/** `Retry-After`, in ms: seconds or an HTTP date. */
export function retryAfterMs(header: string | null, now = Date.now()): number | undefined {
  if (!header) return undefined;
  const secs = Number(header);
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
  const at = Date.parse(header);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

/** Lines of `name<sep>value`, each value rendered with the encoder. */
function lines(ctx: StepContext, raw: unknown, sep: ':' | '=', encode?: (v: unknown) => string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const line of String(raw ?? '').split('\n')) {
    const i = line.indexOf(sep);
    if (i === -1 || !line.trim()) continue;
    const name = line.slice(0, i).trim();
    if (name) out.push([name, ctx.render(line.slice(i + 1).trim(), encode).replace(/[\r\n]+/g, ' ')]);
  }
  return out;
}

/**
 * A JSON body. When the template is JSON already, each string in it is a
 * template — a lone `{{ }}` keeps its type — so values can never add or
 * change fields. Otherwise every inserted value is JSON-encoded.
 */
export function jsonBody(ctx: StepContext, raw: string): string {
  if (!raw.trim()) return '';
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return ctx.render(raw, json);
  }
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return v.includes('{{') ? ctx.value(v) : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return JSON.stringify(walk(parsed));
}

/**
 * Adds a connection's credentials to a request: an `Authorization` header, or
 * an API key in a header or the query string.
 */
export function applyAuth(conn: Connection, url: URL, headers: Headers): void {
  const a = conn.auth;
  if (a.kind === 'bearer') headers.set('Authorization', `Bearer ${a.token}`);
  else if (a.kind === 'oauth2') headers.set('Authorization', `Bearer ${a.accessToken}`);
  else if (a.kind === 'basic') headers.set('Authorization', `Basic ${btoa(`${a.username}:${a.password}`)}`);
  else if (a.in === 'header') headers.set(a.name, a.value);
  else url.searchParams.set(a.name, a.value);
}

/** The smaller of the host's cap for a handler and the tenant's limit: 10 MB by default. */
export const bodyLimit = (o: HttpOptions, ctx?: StepContext) => Math.min(o.maxResponseBytes ?? Infinity, ctx?.limits?.httpResponseBytes ?? 10 * 1024 * 1024);

/** A response's body as text, refusing one over `max` bytes as it streams in (`limit.response`) rather than buffering it. */
export async function readBody(res: Response, max: number): Promise<string> {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > max) {
    await res.body?.cancel();
    throw new LimitError(`The response is over ${max} bytes (limits.httpResponseBytes)`, 'limit.response');
  }
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new LimitError(`The response is over ${max} bytes (limits.httpResponseBytes)`, 'limit.response');
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) {
    all.set(c, off);
    off += c.length;
  }
  return new TextDecoder().decode(all);
}

/** The default fetch, pinned to checked addresses (./pinned), one per options. */
const pinned = new WeakMap<GuardOptions, FetchLike>();
const defaultFetch = (o: HttpOptions): FetchLike => {
  let f = pinned.get(o);
  if (!f) pinned.set(o, (f = pinnedFetch(o)));
  return f;
};

/** Headers a redirect to another origin keeps; everything else, credentials included, stays behind. */
const CROSS_ORIGIN = ['accept', 'accept-language', 'user-agent'];

/** Fetch with each redirect checked by the guard. */
export async function guardedFetch(url: URL, init: RequestInit, o: HttpOptions): Promise<Response> {
  const doFetch = o.fetch ?? defaultFetch(o);
  let current = url;
  let req = init;
  for (let hop = 0; ; hop++) {
    await guardUrl(current, o);
    const res = await doFetch(current.toString(), { ...req, redirect: 'manual' });
    const location = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !location) return res;
    await res.body?.cancel();
    if (hop >= (o.maxRedirects ?? 5)) throw new FatalError('Too many redirects', { code: 'http.redirects' });
    const next = new URL(location, current);
    const h = new Headers(req.headers);
    if (res.status === 303 || ((res.status === 301 || res.status === 302) && req.method !== 'GET' && req.method !== 'HEAD')) {
      req = { ...req, method: 'GET', body: undefined };
      h.delete('content-type');
    }
    // Another scheme, host or port gets only the safe headers, never credentials.
    if (next.origin !== current.origin) {
      for (const name of [...h.keys()]) if (!CROSS_ORIGIN.includes(name) && !(name === 'content-type' && req.body != null)) h.delete(name);
    }
    req = { ...req, headers: h };
    current = next;
  }
}

/**
 * The handler for `http.request`: renders the URL, headers and body
 * with each value encoded for where it lands, then makes the guarded call.
 */
export function httpRequest(o: HttpOptions = {}): StepHandler {
  return async (ctx) => {
    const raw = ctx.raw;
    const method = String(ctx.settings.method ?? 'GET').toUpperCase();
    let url: URL;
    try {
      url = new URL(ctx.render(String(raw.url ?? ''), (v) => encodeURIComponent(text(v))));
    } catch {
      throw new FatalError('The URL isn’t valid', { code: 'http.url', field: 'url' });
    }
    for (const [name, value] of lines(ctx, raw.query, '=')) url.searchParams.append(name, value);
    const headers = new Headers();
    for (const [name, value] of lines(ctx, raw.headers, ':')) {
      try {
        headers.append(name, value);
      } catch {
        throw new FatalError(`“${name}” isn’t a valid header`, { code: 'http.header', field: 'headers' });
      }
    }
    const connectionId = ctx.settings.auth === 'connection' ? String(ctx.settings.connection ?? '') : '';
    if (connectionId) applyAuth(await ctx.connection(connectionId), url, headers);
    if (ctx.settings.sendIdempotencyKey) headers.set('Idempotency-Key', ctx.idempotencyKey);

    let body: string | undefined;
    if (!['GET', 'HEAD'].includes(method) && raw.body) {
      const type = String(ctx.settings.bodyType ?? 'json');
      if (type === 'json') {
        body = jsonBody(ctx, String(raw.body));
        if (!headers.has('content-type')) headers.set('content-type', 'application/json');
      } else if (type === 'form') {
        body = new URLSearchParams(lines(ctx, raw.body, '=')).toString();
        if (!headers.has('content-type')) headers.set('content-type', 'application/x-www-form-urlencoded');
      } else body = ctx.render(String(raw.body));
    }

    let res: Response;
    try {
      res = await guardedFetch(url, { method, headers, body, signal: ctx.signal }, o);
    } catch (err) {
      if (err instanceof FatalError || err instanceof LimitError) throw err;
      if ((err as Error)?.name === 'AbortError') throw err;
      throw new RetryableError(`Couldn’t reach ${url.host}: ${(err as Error).message}`, { code: 'http.network' });
    }
    const textBody = await readBody(res, bodyLimit(o, ctx));
    const type = res.headers.get('content-type') ?? '';
    let parsed: unknown = textBody;
    if (type.includes('json') && textBody) {
      try {
        parsed = JSON.parse(textBody);
      } catch {
        parsed = textBody;
      }
    }
    const output = { status: res.status, statusText: res.statusText, headers: Object.fromEntries(res.headers.entries()), body: parsed };
    // An API that answers 200 with an error in its body (CAT-08).
    const check = res.ok && raw.errorWhen ? parseErrorCheck(String(raw.errorWhen)) : null;
    const said = check && bodyError(check, parsed);
    if (said) throw new FatalError(`${url.host} answered ${res.status} with an error: ${said}`, { code: 'http.bodyError' });
    if (res.ok || ctx.settings.allowErrors) return { output };

    const summary = `${res.status} ${res.statusText || ''}`.trim();
    if (res.status === 401 && connectionId) await ctx.needsReauth(connectionId, summary);
    if (res.status === 429 || res.status >= 500 || res.status === 408) {
      throw new RetryableError(`${url.host} answered ${summary}`, { code: `http.${res.status}`, retryAfterMs: retryAfterMs(res.headers.get('retry-after')) });
    }
    throw new FatalError(`${url.host} answered ${summary}`, { code: `http.${res.status}` });
  };
}
