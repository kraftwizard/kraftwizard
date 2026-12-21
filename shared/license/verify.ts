/**
 * Offline licence verification, shared by both commercial builders —
 * `@kraftwizard/forms-builder` and `@kraftwizard/workflow-builder` — so there is one
 * verifier and one key ring. Each package bundles this file; neither depends
 * on the other.
 *
 * A key is `<base64url payload>.<base64url signature>`. The payload is JSON;
 * the signature is ECDSA P-256 over the payload bytes, made with a private key
 * only the vendor holds. The public key is embedded below, so verification is
 * pure local computation: no network call, no telemetry, works air-gapped, and
 * a customer behind a corporate firewall is never locked out of software they
 * paid for.
 *
 * ECDSA P-256 rather than Ed25519 because WebCrypto support for Ed25519 is
 * still uneven across browsers, and a signature scheme that fails to verify on
 * Safari is worse than one that is marginally less fashionable. Where
 * WebCrypto is missing altogether — browsers keep it from pages served over
 * plain HTTP — the same signature is checked in plain JavaScript (`./p256`).
 *
 * This cannot stop a determined attacker — client-side licence checks never
 * can, since the code runs on their machine. It is a honest-customer speed
 * bump and a compliance record, which is what the EULA actually rests on.
 */

import { sha256, verifyP256 } from './p256';

/** What a licence is for. Keys issued before products existed are for Forms. */
export type LicenseProduct = 'forms' | 'workflow' | 'suite';

/**
 * A licence key's payload, format 2. `scripts/sign-license.mjs` writes its
 * keys in this order: `v`, `kid`, `customer`, `tier`, `product`, `domains`,
 * `subdomains`, `previews`, `allow`, `issued`, `updatesUntil`, leaving out an
 * optional key it has no value for. The signature covers the payload's bytes
 * as they are, so the order is the signer's convention, not something checked.
 */
export interface LicensePayload {
  /** Payload format version: 2. A key of any other version is refused. */
  v: 2;
  /** Id of the vendor key that signed it (see `PUBLIC_KEYS`); every key has one. The exempt origins' stand-in has none. */
  kid?: string;
  /** Who the licence was issued to. Shown in the console notice. */
  customer: string;
  /** Forms: startup, business, enterprise. Workflow: internal, saas, oem. */
  tier: 'startup' | 'business' | 'enterprise' | 'internal' | 'saas' | 'oem';
  /** The product it unlocks; `suite` unlocks both. Missing means Forms. */
  product?: LicenseProduct;
  /** The hostnames permitted in production, each exactly: lower case, no scheme, port, path or trailing dot, and no wildcard. */
  domains: string[];
  /** Whether each of `domains` covers its subdomains too (`app.acme.com` for `acme.com`). Missing means no. */
  subdomains?: boolean;
  /** Preview deployments the key covers without counting against the tier's domains: each a project's host on Vercel, Netlify or Cloudflare Pages (`acme.vercel.app`), covering its per-deploy hosts too. */
  previews?: string[];
  /**
   * Where else the key may run without a watermark: any host, for a
   * SaaS whose tenants bring their own domains (`customDomains`); a page
   * opened from a file (`file`); an Electron app (`electron`).
   */
  allow?: Array<'customDomains' | 'file' | 'electron'>;
  /** ISO date the key was issued. */
  issued: string;
  /** ISO date after which no *newly released* version is covered by updates: a later one runs, licensed, with a console warning. */
  updatesUntil: string;
}

/** Where the page runs: its hostname and protocol, and whether in Electron. A bare hostname is an `https:` page. */
export interface LicenseHost {
  hostname: string;
  protocol?: string;
  electron?: boolean;
}

/** The current page's {@link LicenseHost}, from `window.location` and the user agent; empty on a server. */
export function currentHost(g: { location?: { hostname: string; protocol: string }; navigator?: { userAgent?: string } } = globalThis as never): Required<LicenseHost> {
  return { hostname: g.location?.hostname ?? '', protocol: g.location?.protocol ?? '', electron: /\bElectron\//.test(g.navigator?.userAgent ?? '') };
}

/**
 * The result of a licence check: still `checking`, `licensed` with the key's
 * payload, or `unlicensed` with the reason.
 */
export type LicenseStatus =
  | { state: 'checking' }
  | {
      state: 'licensed';
      payload: LicensePayload;
      /**
       * `updates_lapsed`: this version was released after the key's
       * `updatesUntil`. It stays licensed, with no watermark and no
       * branding; the check prints a console warning, and renewing covers it.
       */
      warning?: 'updates_lapsed';
    }
  | { state: 'unlicensed'; reason: string };

/**
 * Trusted vendor public keys (SPKI, base64), by key id.
 *
 * A key id is the first 16 hex digits of the SHA-256 of the base64 text —
 * the fingerprint `pack:check` uses, and the `kid` `scripts/sign-license.mjs`
 * writes into every licence it issues. Only production keys belong here, and
 * their private halves never leave the key service that signs with them.
 *
 * Rotating: add the new key, start signing with it, and keep the previous one
 * here so licences it signed stay valid. Removing a key revokes everything it
 * signed — the remedy for a leaked signing key, which with a single embedded
 * key could only be had by invalidating every customer at once.
 */
const PUBLIC_KEYS: Record<string, string> = {
  // Production key 1 (December 2026): ECDSA P-256, held in the licence signer's key service (OpenBao transit, `kraftwizard-licence` version 1).
  '69ed47a788071ba8':
    'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEQlMzuqRLAPmrNRbXp3v/gF8UmzWutd4R97RNL9KwXxYTdrXmZpUz31WZ70MKUiN9iO8M366A9cydagrb5JC4Tw==',
};

/**
 * Individual licences revoked — refunded, charged back, leaked — as the first
 * 16 hex digits of the SHA-256 of the whole key string
 * (`node scripts/sign-license.mjs revoke <key>` prints the line). Shipped with
 * each release, so a revocation reaches every installation that upgrades.
 */
const REVOKED_KEYS: readonly string[] = [];

/** The products whose `updates_lapsed` warning this page has printed: once each. */
const lapsedWarned = new Set<string>();

/** The first 16 hex digits of the SHA-256 of `text`: key ids and revocations. */
function fingerprint(text: string): string {
  return Array.from(sha256(new TextEncoder().encode(text)).subarray(0, 8), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
}

export interface VerifyLicenseOptions {
  /** Trusted public keys by key id; defaults to the embedded ring. */
  publicKeys?: Record<string, string>;
  /** Fingerprints of revoked licence keys; defaults to the embedded list. */
  revoked?: readonly string[];
  /** The installed version's release date (ISO); defaults to the build's. */
  releaseDate?: string;
  /** @deprecated Pass the product as `verifyLicense`'s third argument. */
  product?: 'forms' | 'workflow';
}

/** Set by the build (tsup `define`); absent when the source runs unbuilt, as in tests. */
declare const __KRAFTWIZARD_RELEASE_DATE__: string | undefined;
const RELEASE_DATE = typeof __KRAFTWIZARD_RELEASE_DATE__ === 'string' ? __KRAFTWIZARD_RELEASE_DATE__ : undefined;

/**
 * Origins that never need a licence: this machine, as `localhost`, a
 * `.localhost` name or a loopback address. Not `.local`, which is any machine
 * on the network, nor `0.0.0.0`.
 */
const EXEMPT_HOSTNAME = /^(localhost|[\w-]+(\.[\w-]+)*\.localhost|127(\.\d{1,3}){3}|\[::1\])$/i;

/**
 * A preview deployment the key lists. Each entry is a project's host on a
 * standard preview platform (the "standard preview hosts" the licence says
 * don't count against the domains), and covers that host and the platform's
 * per-deploy hosts for the project: on Vercel `acme.vercel.app` and
 * `acme-<anything>.vercel.app`; on Netlify `acme.netlify.app` and
 * `<anything>--acme.netlify.app`; on Cloudflare Pages `acme.pages.dev` and
 * `<anything>.acme.pages.dev`. An entry on any other host covers nothing.
 */
function previewCovers(preview: string, hostname: string): boolean {
  const m = /^([a-z0-9-]+)\.(vercel\.app|netlify\.app|pages\.dev)$/.exec(normaliseHost(preview));
  if (!m) return false;
  const [, project, platform] = m;
  const suffix = `.${platform}`;
  if (hostname === `${project}${suffix}`) return true;
  if (platform === 'pages.dev') return hostname.endsWith(`.${project}${suffix}`);
  if (!hostname.endsWith(suffix)) return false;
  const label = hostname.slice(0, -suffix.length);
  if (label.includes('.')) return false;
  return platform === 'vercel.app' ? label.startsWith(`${project}-`) : label.endsWith(`--${project}`);
}

function base64UrlToBytes(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  // An ArrayBuffer rather than a Uint8Array: TypeScript 5.9 made typed arrays
  // generic over their backing buffer, and WebCrypto's `BufferSource` only
  // accepts an ArrayBuffer-backed view.
  return buffer;
}

/**
 * Check an ECDSA P-256 / SHA-256 signature: with WebCrypto where the page has
 * it, else in plain JavaScript. Browsers withhold `crypto.subtle` from pages
 * served over plain HTTP, and a valid key used to read as unlicensed there.
 */
async function verifySignature(
  spki: ArrayBuffer,
  signature: ArrayBuffer,
  payload: ArrayBuffer
): Promise<boolean> {
  const subtle = typeof crypto === 'undefined' ? undefined : crypto.subtle;
  if (!subtle) {
    return verifyP256(new Uint8Array(spki), new Uint8Array(signature), new Uint8Array(payload));
  }
  const publicKey = await subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'verify',
  ]);
  return subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, signature, payload);
}

/** True when this origin may run unlicensed without a watermark. */
export function isExemptOrigin(hostname: string): boolean {
  return EXEMPT_HOSTNAME.test(normaliseHost(hostname));
}

/** A fully qualified `example.com.` is `example.com`; it failed every match. */
function normaliseHost(hostname: string): string {
  return hostname.toLowerCase().replace(/\.+$/, '');
}

/** A licensed domain covers itself, and with `subdomains` its subdomains (`app.example.com` for `example.com`). No wildcard. */
function domainMatches(licensed: string, hostname: string, subdomains: boolean): boolean {
  const target = normaliseHost(licensed);
  return hostname === target || (subdomains && hostname.endsWith(`.${target}`));
}

/**
 * Verify a licence key against the current origin.
 *
 * Never throws — a malformed key is "unlicensed", not a crash. The builder must
 * keep working either way; a licence check that breaks the product generates
 * support tickets, not sales.
 */
export async function verifyLicense(
  key: string | undefined,
  /** The page's hostname, or its {@link LicenseHost} (`currentHost()`), which also covers files and Electron. */
  host: string | LicenseHost,
  /** The product checking: a key for another product doesn't unlock it. */
  product: 'forms' | 'workflow',
  /**
   * Override the vendor public keys — one SPKI string, or options with a key
   * ring and a revocation list. Used by the test suite, and by anyone
   * self-hosting a fork with their own signing key.
   *
   * This is not a weakening: a client-side licence check runs on the user's
   * machine, so anyone determined enough to pass a different key here could
   * equally patch the bundle. The gate is a speed bump and a compliance
   * record, which is what the EULA rests on — see the note at the top.
   */
  trust: string | VerifyLicenseOptions = {}
): Promise<LicenseStatus> {
  // A caller from before the product was an argument (plain JavaScript) passed the trust third: it checks Forms, as it did.
  if (product !== 'forms' && product !== 'workflow') {
    trust = (product as unknown as string | VerifyLicenseOptions | undefined) ?? {};
    product = (typeof trust === 'object' && trust.product) || 'forms';
  }
  const options: VerifyLicenseOptions =
    typeof trust === 'string' ? { publicKeys: { [fingerprint(trust)]: trust } } : trust;
  const publicKeys = options.publicKeys ?? PUBLIC_KEYS;
  const revoked = options.revoked ?? REVOKED_KEYS;
  const releaseDate = options.releaseDate ?? RELEASE_DATE;
  const where: LicenseHost = typeof host === 'string' ? { hostname: host } : host;
  const hostname = normaliseHost(where.hostname ?? '');

  if (isExemptOrigin(hostname)) {
    return {
      state: 'licensed',
      payload: {
        v: 2,
        customer: 'Local development',
        tier: 'startup',
        domains: [hostname],
        updatesUntil: '9999-12-31',
        issued: '1970-01-01',
      },
    };
  }

  if (!key) return { state: 'unlicensed', reason: 'No licence key supplied' };
  // A number or an object from plain JavaScript threw below, so the check
  // never settled: "never throws" holds for any value.
  if (typeof key !== 'string') return { state: 'unlicensed', reason: 'The licence key is not a string' };

  const [payloadPart, signaturePart] = key.trim().split('.');
  if (!payloadPart || !signaturePart) {
    return { state: 'unlicensed', reason: 'Licence key is malformed' };
  }

  if (revoked.includes(fingerprint(key.trim()))) {
    return { state: 'unlicensed', reason: 'Licence key has been revoked' };
  }

  try {
    const payloadBytes = base64UrlToBytes(payloadPart);
    const signature = base64UrlToBytes(signaturePart);
    // Read before it is verified only to choose the key to verify it with.
    const claimed = JSON.parse(new TextDecoder().decode(payloadBytes)) as LicensePayload;

    // A key names the vendor key that signed it; one issued before key ids
    // existed may be signed by any trusted key.
    // Format 2 only: no customer key of any other format was ever issued.
    if (claimed.v !== 2) return { state: 'unlicensed', reason: 'Licence key is of a format this version does not read; ask for a new key' };
    const spki = typeof claimed.kid === 'string' ? publicKeys[claimed.kid] : undefined;
    if (spki === undefined) {
      return { state: 'unlicensed', reason: 'Licence was signed with a signing key this version does not trust' };
    }
    if (!(await verifySignature(base64UrlToBytes(spki), signature, payloadBytes))) {
      return { state: 'unlicensed', reason: 'Licence signature does not verify' };
    }

    const payload = claimed;

    // A Workflow key must not unlock the Forms builder, nor the reverse.
    const wanted = product;
    const keyFor = payload.product ?? 'forms';
    if (keyFor !== wanted && keyFor !== 'suite') {
      return { state: 'unlicensed', reason: `Licence is for KraftWizard ${keyFor === 'workflow' ? 'Workflow' : 'Forms'}, not ${wanted === 'workflow' ? 'Workflow' : 'Forms'}` };
    }

    // Electron and files first: their hostnames say nothing. Then the domains, the previews, or any domain (G-34).
    const allow = Array.isArray(payload.allow) ? payload.allow : [];
    const domains = Array.isArray(payload.domains) ? payload.domains : [];
    const previews = Array.isArray(payload.previews) ? payload.previews : [];
    const covered = domains.some((d) => domainMatches(d, hostname, payload.subdomains === true)) || previews.some((p) => previewCovers(p, hostname));
    if (where.electron && !covered && !allow.includes('electron')) return { state: 'unlicensed', reason: 'Licence does not cover Electron apps' };
    if (where.protocol === 'file:' && !where.electron && !allow.includes('file')) return { state: 'unlicensed', reason: 'Licence does not cover pages opened from a file' };
    if (!where.electron && where.protocol !== 'file:' && !covered && !allow.includes('customDomains')) {
      return {
        state: 'unlicensed',
        reason: `Licence does not cover ${hostname} (covers ${domains.join(', ') || 'nothing'})`,
      };
    }

    // The update window: a licence covers the versions released before its
    // `updatesUntil` with updates. This compares that with the day *this*
    // version was built, which never changes once it is installed. A later
    // version still runs licensed, with no watermark and no branding: a
    // console warning says to renew. Printed here, in the check, which the
    // workflow builder loads lazily, so neither builder's editor grows.
    const until = typeof payload.updatesUntil === 'string' ? payload.updatesUntil.slice(0, 10) : '';
    if (releaseDate && until && until < releaseDate.slice(0, 10)) {
      const name = product === 'workflow' ? 'Workflow' : 'Forms';
      // In a browser only, so a server's check stays quiet, and once a page for each product.
      if (typeof document !== 'undefined' && !lapsedWarned.has(product)) {
        lapsedWarned.add(product);
        console.warn(
          `[KraftWizard] Your KraftWizard ${name} licence covers versions released until ${until}; this version was released on ${releaseDate.slice(0, 10)}. ` +
            `It stays licensed, with no watermark. Renew for updates: https://${product}.kraftwizard.com/pricing`
        );
      }
      return { state: 'licensed', payload, warning: 'updates_lapsed' };
    }

    return { state: 'licensed', payload };
  } catch (error) {
    // Include the cause. A bare "could not be read" is undiagnosable for a
    // paying customer whose key is fine but whose environment is not.
    const detail = error instanceof Error ? error.message : String(error);
    return { state: 'unlicensed', reason: `Licence key could not be read: ${detail}` };
  }
}
