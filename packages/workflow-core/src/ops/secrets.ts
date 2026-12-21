/**
 * External secret managers on the credentials adapter: resolve a
 * tenant's secret from HashiCorp Vault, AWS Secrets Manager or any other
 * store, cached for a short time. No vendor SDK: Vault through its HTTP API
 * and the `fetch` you give (by default through the outbound guard, pinned to
 * the address it checked: pass `allowHost` for a Vault on your own network),
 * AWS through the `getSecretValue` you give (the SDK's client, or anything
 * shaped like it). Keep each tenant's secrets under a path of its own — the
 * path functions get the tenant ID.
 */
import type { Connection, CredentialsAdapter } from '../runtime/types';
import type { GuardOptions } from '../steps-external/guard';
import { guardedFetch, readBody } from '../steps-external/http';

/** Looks up one secret of one tenant; undefined when there is none. */
export type SecretResolver = (tenantId: string, name: string) => Promise<string | undefined>;

type Fetch = (url: string, init: { method: string; headers: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** The default: guarded and pinned, the answer read up to 1 MB. */
const guarded =
  ({ resolveHost, allowHost, blockHost }: GuardOptions): Fetch =>
  async (url, init) => {
    const res = await guardedFetch(new URL(url), init, { resolveHost, allowHost, blockHost });
    const text = await readBody(res, 1024 * 1024);
    return { ok: res.ok, status: res.status, json: async () => JSON.parse(text) };
  };

/**
 * A resolver that remembers values for `ttlMs` (60 s) and a miss for as long,
 * so a busy run doesn't call the store for every step. Concurrent lookups of
 * one secret share a call.
 */
export function cachedSecrets(resolve: SecretResolver, o: { ttlMs?: number; now?: () => number } = {}): SecretResolver & { clear(): void } {
  const ttl = o.ttlMs ?? 60_000;
  const now = o.now ?? Date.now;
  const cache = new Map<string, { until: number; value: Promise<string | undefined> }>();
  const fn = ((tenantId: string, name: string) => {
    const key = `${tenantId}\u0000${name}`;
    const hit = cache.get(key);
    if (hit && hit.until > now()) return hit.value;
    const value = resolve(tenantId, name);
    cache.set(key, { until: now() + ttl, value });
    // A failure isn't cached: the next lookup tries again.
    value.catch(() => cache.delete(key));
    return value;
  }) as SecretResolver & { clear(): void };
  fn.clear = () => cache.clear();
  return fn;
}

/**
 * HashiCorp Vault's KV version 2 engine: `GET <address>/v1/<mount>/data/<path>`
 * with the token, reading `field` (default `value`) of the secret's data. A
 * 404 is a missing secret; other failures throw, and the step retries.
 */
export function vaultSecrets(o: { address: string; token: string | (() => Promise<string>); mount?: string; path: (tenantId: string, name: string) => string; field?: string; namespace?: string; fetch?: Fetch } & GuardOptions): SecretResolver {
  const f = o.fetch ?? guarded(o);
  return async (tenantId, name) => {
    const token = typeof o.token === 'function' ? await o.token() : o.token;
    const url = `${o.address.replace(/\/$/, '')}/v1/${o.mount ?? 'secret'}/data/${o.path(tenantId, name).split('/').map(encodeURIComponent).join('/')}`;
    const res = await f(url, { method: 'GET', headers: { 'X-Vault-Token': token, ...(o.namespace ? { 'X-Vault-Namespace': o.namespace } : {}) } });
    if (res.status === 404) return undefined;
    if (!res.ok) throw new Error(`Vault answered ${res.status}`);
    const body = (await res.json()) as { data?: { data?: Record<string, unknown> } };
    const v = body.data?.data?.[o.field ?? 'value'];
    return v === undefined || v === null ? undefined : String(v);
  };
}

/**
 * AWS Secrets Manager: `getSecretValue(secretId)` — wrap the SDK client's
 * `GetSecretValueCommand` — reading the string, or one key of it as JSON. A
 * `ResourceNotFoundException` is a missing secret.
 */
export function awsSecrets(o: { getSecretValue: (secretId: string) => Promise<{ SecretString?: string }>; secretId: (tenantId: string, name: string) => string; jsonKey?: string }): SecretResolver {
  return async (tenantId, name) => {
    let out: { SecretString?: string };
    try {
      out = await o.getSecretValue(o.secretId(tenantId, name));
    } catch (e) {
      if ((e as { name?: string }).name === 'ResourceNotFoundException') return undefined;
      throw e;
    }
    const s = out.SecretString;
    if (s === undefined || !o.jsonKey) return s;
    const v = (JSON.parse(s) as Record<string, unknown>)[o.jsonKey];
    return v === undefined ? undefined : String(v);
  };
}

/** A credentials adapter whose secrets come from a secret manager, and connections from wherever you keep them. */
export function secretManagerCredentials(o: { secret: SecretResolver; connection?: (tenantId: string, connectionId: string) => Promise<Connection | undefined> } & Pick<CredentialsAdapter, 'refresh' | 'needsReauth'>): CredentialsAdapter {
  return {
    secret: o.secret,
    connection: o.connection ?? (async () => undefined),
    ...(o.refresh ? { refresh: o.refresh } : {}),
    ...(o.needsReauth ? { needsReauth: o.needsReauth } : {}),
  };
}
