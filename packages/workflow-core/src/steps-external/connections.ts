/**
 * Connection tests: the call a connection type declares, made on
 * the server with the connection's credentials, through the outbound guard
 *. The host's connections adapter returns the result to the
 * editor, which shows it inline.
 */
import type { ConnectionManifest } from '../steps/connections';
import type { Connection } from '../runtime/types';
import { bodyError, parseErrorCheck } from '../steps/error-check';
import { applyAuth, bodyLimit, guardedFetch, readBody, type HttpOptions } from './http';

/** What a connection test found: whether it works, and a message to show. */
export interface ConnectionTestResult {
  ok: boolean;
  /** The test call's HTTP status, when it got an answer. */
  status?: number;
  /** The credentials were refused (401 or 403): the person must reconnect. */
  needsReauth?: boolean;
  message: string;
}

/**
 * Tests a connection with its type's test call. A type without one can't be
 * tested here; the answer says so. Never throws for a failed check.
 */
export async function testConnection(manifest: ConnectionManifest, connection: Connection, o: HttpOptions = {}): Promise<ConnectionTestResult> {
  const t = manifest.test;
  if (!t) return { ok: false, message: `${manifest.label} connections have no test call` };
  const url = new URL(t.url);
  const headers = new Headers({ accept: 'application/json' });
  applyAuth(connection, url, headers);
  let res: Response;
  try {
    res = await guardedFetch(url, { method: t.method ?? 'GET', headers, signal: AbortSignal.timeout(15_000) }, o);
  } catch (e) {
    return { ok: false, message: `Couldn’t reach ${url.host}: ${(e as Error).message}` };
  }
  const text = await readBody(res, bodyLimit(o)).catch(() => '');
  if (res.status === 401 || res.status === 403) return { ok: false, status: res.status, needsReauth: true, message: `${url.host} refused the credentials (${res.status}); reconnect` };
  if (!res.ok) return { ok: false, status: res.status, message: `${url.host} answered ${res.status} ${res.statusText}`.trim() };
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // Not JSON: only the status counts.
  }
  const check = t.failWhen ? parseErrorCheck(t.failWhen) : null;
  const said = check && bodyError(check, body);
  return said ? { ok: false, status: res.status, message: said } : { ok: true, status: res.status, message: 'Connection works' };
}
