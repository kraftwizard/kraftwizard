/**
 * The outbound request guard. HTTP and connector steps can't reach
 * private, loopback, link-local (including 169.254.169.254) or unique-local
 * addresses by default — checked on the literal host, by name, and again on
 * every redirect. The default fetch (./pinned) resolves the name itself and
 * connects only to the address it checked.
 */
import { FatalError } from '../runtime/errors';

/**
 * Options for the outbound request guard: a DNS resolver, and hosts
 * to allow or block on top of the defaults.
 */
export interface GuardOptions {
  /**
   * Resolves a host name to its addresses. The default fetch uses it in place
   * of Node's `dns.lookup`, and connects only to an address it returned; with
   * your own `fetch`, it is checked before the call and pinning is yours.
   */
  resolveHost?: (host: string) => Promise<string[]>;
  /** Lets through hosts the host trusts, e.g. its own internal API. */
  allowHost?: (host: string) => boolean;
  /** Refuses more hosts. */
  blockHost?: (host: string) => boolean;
  /**
   * Refuses `http:` URLs, a redirect's included: only
   * `https:` goes out, except to hosts `allowHost` lets through, which are the
   * host's own.
   */
  httpsOnly?: boolean;
}

/** Wildcard-DNS services that answer any name with the address in it, e.g. 10.0.0.1.nip.io. */
const WILDCARD_DNS = ['nip.io', 'sslip.io', 'xip.io', 'xip.name', 'nip.direct', 'localtest.me', 'lvh.me', 'vcap.me', 'lacolhost.com', 'localhost.direct', 'traefik.me', 'rbndr.us', '1u.ms'];

/** A host as the guard compares it: no brackets, lower case, no trailing dots (`localhost.` is localhost). */
export const hostOf = (hostname: string) => hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.+$/, '');

/** The error for a host or address a step must not call. */
export const privateError = (host: string, resolved = false) => new FatalError(`${host} ${resolved ? 'resolves to' : 'is'} a private address; steps can’t call it`, { code: 'http.private' });

function ipv4(text: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((p) => p <= 255) ? parts : null;
}

function ipv6Groups(text: string): number[] | null {
  let t = text.replace(/^\[|\]$/g, '').toLowerCase();
  const zone = t.indexOf('%');
  if (zone !== -1) t = t.slice(0, zone);
  if (!t.includes(':')) return null;
  // An embedded IPv4 tail, as in ::ffff:10.0.0.1.
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(t);
  if (tail) {
    const v4 = ipv4(tail[1]);
    if (!v4) return null;
    t = t.slice(0, -tail[1].length) + `${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  const [head, rest] = t.split('::');
  if (t.split('::').length > 2) return null;
  const a = head ? head.split(':') : [];
  const b = rest !== undefined && rest ? rest.split(':') : [];
  const missing = 8 - a.length - b.length;
  if (rest === undefined ? a.length !== 8 : missing < 0) return null;
  const groups = [...a, ...Array(rest === undefined ? 0 : missing).fill('0'), ...b].map((g) => parseInt(g, 16));
  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null;
}

/** Whether an IP address is one a step must not call by default. */
export function isPrivateAddress(address: string): boolean {
  const v4 = ipv4(address);
  if (v4) {
    const [a, b] = v4;
    return (
      a === 0 || // "this" network
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) || // link-local, cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && v4[2] === 0) ||
      (a === 198 && (b === 18 || b === 19)) || // benchmarking
      a >= 224 // multicast and reserved
    );
  }
  const g = ipv6Groups(address);
  if (!g) return false;
  if (g.slice(0, 6).every((x) => x === 0)) return true; // ::, ::1 and IPv4-compatible ::/96
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
    // IPv4-mapped: judge the IPv4 address.
    return isPrivateAddress(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`);
  }
  return (
    (g[0] === 0x64 && g[1] === 0xff9b) || // NAT64, 64:ff9b::/96 and 64:ff9b:1::/48
    g[0] === 0x2002 || // 6to4
    (g[0] === 0x2001 && g[1] === 0) || // Teredo
    (g[0] & 0xfe00) === 0xfc00 || // unique-local
    (g[0] & 0xff80) === 0xfe80 || // link-local and site-local, fe80::/10 and fec0::/10
    (g[0] & 0xff00) === 0xff00 // multicast
  );
}

/** Throws unless `url` is http(s) to a host a step may call. */
export async function guardUrl(url: URL, o: GuardOptions = {}): Promise<void> {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new FatalError(`Only http and https URLs can be called, not ${url.protocol}`, { code: 'http.protocol' });
  if (url.username || url.password) throw new FatalError('Put credentials in a connection, not in the URL', { code: 'http.credentials' });
  const host = hostOf(url.hostname);
  if (o.blockHost?.(host)) throw new FatalError(`${host} is blocked`, { code: 'http.blocked' });
  if (o.allowHost?.(host)) return;
  if (o.httpsOnly && url.protocol !== 'https:') throw new FatalError(`Only https URLs can be called, not ${url.protocol}//${host}`, { code: 'http.insecure', field: 'url' });
  const named = (d: string) => host === d || host.endsWith(`.${d}`);
  if (!host || named('localhost') || host.endsWith('.internal') || WILDCARD_DNS.some(named) || isPrivateAddress(host)) throw privateError(host);
  if (o.resolveHost && !ipv4(host) && !ipv6Groups(host)) {
    if ((await o.resolveHost(host)).some(isPrivateAddress)) throw privateError(host, true);
  }
}
