/**
 * The default outbound fetch: Node's `http(s).request` with a lookup
 * that resolves the name, refuses a private address and hands the socket only
 * the addresses it checked, so the address checked is the address connected
 * to and DNS rebinding has no window. Node's modules load on the first call,
 * so code that imports the guard still loads, and bundles, outside Node.
 * `guardedFetch` uses it when the host gives no `fetch` of its own. A host
 * that passes its own `fetch` — to route some hosts to fakes, say — keeps
 * the pinning by handing every other request to one of these:
 *
 *   const pinned = pinnedFetch(guard);
 *   builtInHandlers({ ...guard, fetch: (url, init) => (isFake(url) ? fakes(url, init) : pinned(url, init)) });
 */
import type { LookupFunction } from 'node:net';
import { hostOf, isPrivateAddress, privateError, type GuardOptions } from './guard';
import type { FetchLike } from './http';

const NO_BODY = [101, 204, 205, 304];

/**
 * A Node module, loaded without an import a browser bundler would try to
 * resolve: the editor's ops screens import ./ops, whose log sinks use this.
 */
const builtin = async <T>(id: string): Promise<T> => (globalThis.process?.getBuiltinModule?.(id) as T | undefined) ?? (import(/* webpackIgnore: true */ /* @vite-ignore */ id) as Promise<T>);

/** A `fetch` that connects only to addresses the guard allows; redirects come back as responses. */
export function pinnedFetch(o: GuardOptions): FetchLike {
  // One keep-alive agent per options, so a socket opened under one allowlist is never reused under another.
  let agents: Promise<{ http: typeof import('node:http'); https: typeof import('node:https'); toWeb: typeof import('node:stream').Readable.toWeb; plain: import('node:http').Agent; tls: import('node:https').Agent; lookup: LookupFunction }> | undefined;
  const load = () =>
    (agents ??= Promise.all([builtin<typeof import('node:http')>('node:http'), builtin<typeof import('node:https')>('node:https'), builtin<typeof import('node:dns')>('node:dns'), builtin<typeof import('node:stream')>('node:stream')]).then(([http, https, dns, stream]) => {
      const lookup: LookupFunction = (hostname, options, cb) => {
        const host = hostOf(hostname);
        (o.resolveHost ? o.resolveHost(host) : dns.promises.lookup(host, { all: true }).then((a) => a.map((x) => x.address)))
          .then((addresses) => {
            if (!addresses.length) throw Object.assign(new Error(`${host} has no address`), { code: 'ENOTFOUND' });
            if (!o.allowHost?.(host) && addresses.some(isPrivateAddress)) throw privateError(host, true);
            const all = addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
            if (options.all) cb(null, all);
            else cb(null, all[0].address, all[0].family);
          })
          .catch((err: NodeJS.ErrnoException) => cb(err, '', 0));
      };
      return { http, https, toWeb: stream.Readable.toWeb, plain: new http.Agent({ keepAlive: true }), tls: new https.Agent({ keepAlive: true }), lookup };
    }));

  return async (url, init) => {
    const { http, https, toWeb, plain, tls, lookup } = await load();
    const target = new URL(url);
    const secure = target.protocol === 'https:';
    const headers = new Headers(init.headers);
    // Node doesn't decompress, so ask for the body as is.
    headers.delete('accept-encoding');
    const body = init.body == null ? undefined : Buffer.from(await new Response(init.body).arrayBuffer());
    const method = (init.method ?? 'GET').toUpperCase();
    return new Promise<Response>((resolve, reject) => {
      const req = (secure ? https : http).request(target, { method, headers: Object.fromEntries(headers), agent: secure ? tls : plain, lookup, signal: init.signal ?? undefined }, (res) => {
        const h = new Headers();
        for (const [name, value] of Object.entries(res.headers)) for (const v of [value ?? []].flat()) h.append(name, v);
        const empty = method === 'HEAD' || NO_BODY.includes(res.statusCode ?? 0);
        try {
          resolve(new Response(empty ? null : (toWeb(res) as ReadableStream<Uint8Array>), { status: res.statusCode, statusText: res.statusMessage, headers: h }));
        } catch (err) {
          // A status Response can't hold, e.g. 600.
          reject(err);
        }
        if (empty) res.resume();
      });
      req.on('error', reject);
      req.end(body);
    });
  };
}
