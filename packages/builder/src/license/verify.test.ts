// Node, not jsdom, deliberately: `verifyLicense` takes the hostname as a
// parameter and touches no DOM. Under jsdom the ArrayBuffers this test creates
// belong to jsdom's realm while `crypto.subtle` comes from Node's, and
// `importKey` rejects them with "2nd argument is not instance of ArrayBuffer" —
// a cross-realm artifact that cannot happen in a real browser.
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { createHash, webcrypto } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { currentHost, verifyLicense, isExemptOrigin } from './verify';

/**
 * The licence gate.
 *
 * Two properties matter, and they pull in opposite directions: a forged or
 * wrong-domain key must not pass, and a *failure of any kind* must leave the
 * builder working. Software that stops working because a licence check had a
 * bad day generates support tickets, not sales.
 *
 * The suite signs keys with a throwaway keypair and injects the public half,
 * so it exercises the real WebCrypto path rather than a stub.
 */

const b64url = (buf: ArrayBuffer) =>
  Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

let signKey: CryptoKey;
let attackerKey: CryptoKey;
let testPublicKey: string;

/** The first 16 hex digits of a SHA-256: a key id, or a revoked key's fingerprint. */
const fingerprint = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

/** `verifyLicense` with the test keypair's public half. */
const verify = (key: string | undefined, host: string) =>
  verifyLicense(key, host, 'forms', testPublicKey);

/** The test keypair's public half as a key ring, by its id. */
const own = () => ({ [fingerprint(testPublicKey)]: testPublicKey });

/** A format 2 key with this payload, naming the test keypair unless the payload names another. */
async function makeKey(
  payload: Record<string, unknown>,
  key: CryptoKey = signKey
): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify({ v: 2, kid: fingerprint(testPublicKey), ...payload }));
  const sig = await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes);
  return `${b64url(bytes.buffer as ArrayBuffer)}.${b64url(sig)}`;
}

beforeAll(async () => {
  // Node 18 does not expose `crypto` as a global. Injecting Node's own
  // implementation keeps the ArrayBuffers and the SubtleCrypto in one realm,
  // which is what jsdom could not do.
  if (!globalThis.crypto?.subtle) {
    Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  }

  const pair = (await webcrypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;
  signKey = pair.privateKey;
  testPublicKey = Buffer.from(
    await webcrypto.subtle.exportKey('spki', pair.publicKey)
  ).toString('base64');

  const attacker = (await webcrypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;
  attackerKey = attacker.privateKey;
});

describe('exempt origins', () => {
  // Evaluation must be frictionless: no key needed to try it locally.
  for (const host of ['localhost', '127.0.0.1', '127.0.0.2', '[::1]', 'app.localhost']) {
    it(`${host} needs no licence`, () => {
      expect(isExemptOrigin(host)).toBe(true);
    });
  }

  // A `.local` name is any machine on the network, and 0.0.0.0 isn't loopback (G-34).
  for (const host of ['example.com', 'app.acme.io', 'localhost.evil.com', 'myapp.local', 'printer.local', '0.0.0.0', '127.0.0.1.evil.com']) {
    it(`${host} is not exempt`, () => {
      expect(isExemptOrigin(host)).toBe(false);
    });
  }

  it('resolves as licensed without a key on localhost', async () => {
    const status = await verify(undefined, 'localhost');
    expect(status.state).toBe('licensed');
  });
});

describe('rejection', () => {
  // Each of these must be "unlicensed", never a throw.

  it('no key on a real domain', async () => {
    const status = await verify(undefined, 'acme.com');
    expect(status).toMatchObject({ state: 'unlicensed' });
  });

  it('a key with no signature part', async () => {
    const status = await verify('notarealkey', 'acme.com');
    expect(status).toMatchObject({ state: 'unlicensed', reason: 'Licence key is malformed' });
  });

  it('garbage that is not base64', async () => {
    const status = await verify('!!!.???', 'acme.com');
    expect(status.state).toBe('unlicensed');
  });

  it('an empty string', async () => {
    expect((await verify('', 'acme.com')).state).toBe('unlicensed');
  });

  it('a key signed by someone else', async () => {
    const forged = await makeKey(
      { customer: 'Attacker', tier: 'enterprise', domains: ['acme.com'], issued: '2026-01-01', updatesUntil: '2099-01-01' },
      attackerKey
    );
    expect((await verify(forged, 'acme.com')).state).toBe('unlicensed');
  });

  it('a genuine key whose payload was edited afterwards', async () => {
    const real = await makeKey({
      customer: 'Acme', tier: 'startup', domains: ['acme.com'],
      issued: '2026-01-01', updatesUntil: '2027-01-01',
    });
    const [, sig] = real.split('.');
    const tampered = new TextEncoder().encode(
      JSON.stringify({ v: 2, kid: fingerprint(testPublicKey), customer: 'Acme', tier: 'enterprise', domains: ['evil.com'], issued: '2026-01-01', updatesUntil: '2099-01-01' })
    );
    const forged = `${b64url(tampered.buffer as ArrayBuffer)}.${sig}`;
    expect((await verify(forged, 'evil.com')).state).toBe('unlicensed');
  });
});

describe('domain scope', () => {
  it('covers the licensed apex domain', async () => {
    const key = await makeKey({
      customer: 'Acme', tier: 'startup', domains: ['acme.com'],
      issued: '2026-01-01', updatesUntil: '2027-01-01',
    });
    expect((await verify(key, 'acme.com')).state).toBe('licensed');
  });

  it('covers its subdomains only when the key says subdomains', async () => {
    const exact = await makeKey({ customer: 'Acme', tier: 'startup', domains: ['acme.com'], issued: '2026-01-01', updatesUntil: '2027-01-01' });
    expect((await verify(exact, 'app.acme.com')).state).toBe('unlicensed');
    const all = await makeKey({ customer: 'Acme', tier: 'startup', domains: ['acme.com'], subdomains: true, issued: '2026-01-01', updatesUntil: '2027-01-01' });
    expect((await verify(all, 'app.acme.com')).state).toBe('licensed');
    expect((await verify(all, 'a.b.acme.com')).state).toBe('licensed');
    expect((await verify(all, 'acme.com')).state).toBe('licensed');
    expect((await verify(all, 'evilacme.com')).state).toBe('unlicensed');
  });

  it('does not cover a different domain', async () => {
    const key = await makeKey({
      customer: 'Acme', tier: 'startup', domains: ['acme.com'],
      issued: '2026-01-01', updatesUntil: '2027-01-01',
    });
    const status = await verify(key, 'notacme.com');
    expect(status).toMatchObject({ state: 'unlicensed' });
    if (status.state === 'unlicensed') expect(status.reason).toContain('notacme.com');
  });

  it('is not fooled by a suffix collision', async () => {
    // `evilacme.com` must not match a licence for `acme.com`.
    const key = await makeKey({
      customer: 'Acme', tier: 'startup', domains: ['acme.com'],
      issued: '2026-01-01', updatesUntil: '2027-01-01',
    });
    expect((await verify(key, 'evilacme.com')).state).toBe('unlicensed');
  });

  it('has no wildcard: a `*` or `*.` domain covers nothing', async () => {
    for (const domains of [['*'], ['*.acme.com']]) {
      const key = await makeKey({ customer: 'BigCo', tier: 'enterprise', domains, subdomains: true, issued: '2026-01-01', updatesUntil: '2027-01-01' });
      for (const host of ['anything.example', 'app.acme.com', 'acme.com']) expect((await verify(key, host)).state, `${String(domains)} on ${host}`).toBe('unlicensed');
    }
  });
});

describe('update window', () => {
  it('a lapsed update window does NOT disable the software', async () => {
    // The licence is perpetual for versions released inside the window.
    // Disabling production software when a renewal lapses would be hostile,
    // and is not what the EULA sells.
    const key = await makeKey({
      customer: 'Acme', tier: 'startup', domains: ['acme.com'],
      issued: '2020-01-01', updatesUntil: '2021-01-01',
    });
    expect((await verify(key, 'acme.com')).state).toBe('licensed');
  });

  // BLD-20: one key unlocked every future version. The window is compared
  // with the installed version's release date, which never changes.
  const lapsed = () =>
    makeKey({ customer: 'Acme', tier: 'startup', domains: ['acme.com'], issued: '2020-01-01', updatesUntil: '2021-01-01' });

  it('covers, for good, a version released inside the window, with no warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const status = await verifyLicense(await lapsed(), 'acme.com', 'forms', { publicKeys: own(), releaseDate: '2020-11-30' });
    expect(status).toEqual({ state: 'licensed', payload: expect.objectContaining({ customer: 'Acme' }) });
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('keeps a version released after it licensed, with updates_lapsed and, in a browser, one console warning a page for each product', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const later = { publicKeys: own(), releaseDate: '2021-03-01' };
    // On a server, as here with no document: the status, and no warning.
    const status = await verifyLicense(await lapsed(), 'acme.com', 'forms', later);
    expect(status).toEqual({ state: 'licensed', payload: expect.objectContaining({ customer: 'Acme' }), warning: 'updates_lapsed' });
    expect(warn).not.toHaveBeenCalled();
    // In a browser: once, however often the page checks.
    Object.defineProperty(globalThis, 'document', { value: {}, configurable: true });
    for (let i = 0; i < 3; i++) await verifyLicense(await lapsed(), 'acme.com', 'forms', later);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toMatch(/KraftWizard Forms licence covers versions released until 2021-01-01; this version was released on 2021-03-01\. It stays licensed, with no watermark\. Renew for updates: https:\/\/forms\.kraftwizard\.com\/pricing/u);
    const workflow = await makeKey({ customer: 'Acme', tier: 'internal', product: 'workflow', domains: ['acme.com'], issued: '2020-01-01', updatesUntil: '2021-01-01' });
    expect(await verifyLicense(workflow, 'acme.com', 'workflow', { publicKeys: own(), releaseDate: '2021-03-01' })).toMatchObject({ state: 'licensed', warning: 'updates_lapsed' });
    expect(String(warn.mock.calls[1]?.[0])).toMatch(/KraftWizard Workflow licence .* https:\/\/workflow\.kraftwizard\.com\/pricing/u);
    expect(warn).toHaveBeenCalledTimes(2);
    delete (globalThis as { document?: unknown }).document;
    warn.mockRestore();
  });
});

describe('without WebCrypto', () => {
  // Browsers expose `crypto.subtle` only to secure contexts, so a builder
  // served over plain HTTP (an intranet host, a staging box without TLS)
  // could not check a key, and a paying customer's valid key read as
  // unlicensed.
  async function withoutWebCrypto<T>(run: () => Promise<T>): Promise<T> {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true });
    try {
      return await run();
    } finally {
      if (original) Object.defineProperty(globalThis, 'crypto', original);
    }
  }

  it('still verifies a valid key', async () => {
    const key = await makeKey({
      customer: 'Acme', tier: 'startup', domains: ['acme.com'],
      issued: '2026-01-01', updatesUntil: '2027-01-01',
    });
    const status = await withoutWebCrypto(() => verify(key, 'acme.com'));
    expect(status).toMatchObject({ state: 'licensed', payload: { customer: 'Acme' } });
  });

  it('still rejects a forged key', async () => {
    const forged = await makeKey(
      { customer: 'Attacker', tier: 'enterprise', domains: ['acme.com'], issued: '2026-01-01', updatesUntil: '2099-01-01' },
      attackerKey
    );
    expect((await withoutWebCrypto(() => verify(forged, 'acme.com'))).state).toBe('unlicensed');
  });
});

describe('key rotation and revocation (BLD-21)', () => {
  // The verifier knew exactly one public key and keys carried no key id, so
  // rotating a leaked signing key meant invalidating every customer's licence
  // at once, and a refunded or charged-back key could never be revoked.
  let previousKey: CryptoKey;
  let previousPublic: string;

  beforeAll(async () => {
    const pair = (await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;
    previousKey = pair.privateKey;
    previousPublic = Buffer.from(await webcrypto.subtle.exportKey('spki', pair.publicKey)).toString('base64');
  });

  const acme = (extra: Record<string, unknown> = {}) => ({
    customer: 'Acme', tier: 'startup', domains: ['acme.com'], issued: '2026-01-01', updatesUntil: '2027-01-01', ...extra,
  });
  const ring = () => ({ [fingerprint(testPublicKey)]: testPublicKey, [fingerprint(previousPublic)]: previousPublic });

  it('keeps a key signed before a rotation valid while its public key stays in the ring', async () => {
    const issuedBefore = await makeKey(acme({ kid: fingerprint(previousPublic) }), previousKey);
    expect((await verifyLicense(issuedBefore, 'acme.com', 'forms', { publicKeys: ring() })).state).toBe('licensed');
  });

  it('checks a key against the public key its kid names', async () => {
    const current = await makeKey(acme({ kid: fingerprint(testPublicKey) }));
    expect((await verifyLicense(current, 'acme.com', 'forms', { publicKeys: ring() })).state).toBe('licensed');

    // Signed by the previous key but claiming the current one: no match.
    const mislabelled = await makeKey(acme({ kid: fingerprint(testPublicKey) }), previousKey);
    expect((await verifyLicense(mislabelled, 'acme.com', 'forms', { publicKeys: ring() })).state).toBe('unlicensed');
  });

  it('refuses a key whose signing key is no longer trusted', async () => {
    const retired = await makeKey(acme({ kid: fingerprint(previousPublic) }), previousKey);
    const status = await verifyLicense(retired, 'acme.com', 'forms', {
      publicKeys: { [fingerprint(testPublicKey)]: testPublicKey },
    });
    expect(status).toMatchObject({ state: 'unlicensed', reason: expect.stringContaining('signing key') });
  });

  it('refuses a key of format 1, and one that names no signing key: none was ever issued', async () => {
    const v1 = await makeKey(acme({ v: 1 }));
    expect(await verifyLicense(v1, 'acme.com', 'forms', { publicKeys: ring() })).toMatchObject({ state: 'unlicensed', reason: expect.stringContaining('format') });
    const noKid = await makeKey(acme({ kid: undefined }));
    expect(await verifyLicense(noKid, 'acme.com', 'forms', { publicKeys: ring() })).toMatchObject({ state: 'unlicensed', reason: expect.stringContaining('signing key') });
  });

  it('refuses a revoked key', async () => {
    const refunded = await makeKey(acme({ kid: fingerprint(testPublicKey) }));
    const status = await verifyLicense(refunded, 'acme.com', 'forms', {
      publicKeys: ring(),
      revoked: [fingerprint(refunded)],
    });
    expect(status).toMatchObject({ state: 'unlicensed', reason: expect.stringContaining('revoked') });
  });
});

// These run scripts/sign-license.mjs in a child process, several times.
describe('the signing tool and the verifier agree (BLD-21)', { timeout: 30_000 }, () => {
  it('verifies a key scripts/sign-license.mjs issued, by the id it recorded', async () => {
    const script = join(__dirname, '..', '..', '..', '..', 'scripts', 'sign-license.mjs');
    const keygen = execFileSync(process.execPath, [script, 'keygen'], { encoding: 'utf8' });
    const [, kid, publicKey] = keygen.match(/'([0-9a-f]{16})':\s*'([^']+)'/)!;
    const pem = keygen.slice(keygen.indexOf('-----BEGIN PRIVATE KEY-----'));

    const dir = mkdtempSync(join(tmpdir(), 'kwf-licence-'));
    try {
      writeFileSync(join(dir, 'private.pem'), pem);
      const signed = execFileSync(
        process.execPath,
        [script, 'sign', '--key', join(dir, 'private.pem'), '--customer', 'Acme', '--tier', 'business', '--domains', 'acme.com'],
        { encoding: 'utf8' }
      );
      const key = signed.trim().split('\n').pop()!;

      const status = await verifyLicense(key, 'acme.com', 'forms', { publicKeys: { [kid]: publicKey } });
      expect(status).toMatchObject({ state: 'licensed', payload: { kid, v: 2, customer: 'Acme' } });
      // Format 2's key order, as LicensePayload documents it, optional keys left out.
      expect(Object.keys(status.state === 'licensed' ? status.payload : {})).toEqual(['v', 'kid', 'customer', 'tier', 'domains', 'issued', 'updatesUntil']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the signing tool’s inputs and record (BLD-35)', { timeout: 30_000 }, () => {
  const script = join(__dirname, '..', '..', '..', '..', 'scripts', 'sign-license.mjs');
  /** Run `sign` with a fresh key in a scratch directory. */
  function signIn(dir: string, extra: string[], cwd = dir) {
    const keygen = execFileSync(process.execPath, [script, 'keygen'], { encoding: 'utf8' });
    writeFileSync(join(dir, 'private.pem'), keygen.slice(keygen.indexOf('-----BEGIN PRIVATE KEY-----')));
    return execFileSync(process.execPath, [script, 'sign', '--key', join(dir, 'private.pem'), '--customer', 'Acme', ...extra], {
      encoding: 'utf8',
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  const failure = (fn: () => unknown) => {
    try {
      fn();
    } catch (error) {
      return String((error as { stderr?: string }).stderr ?? error);
    }
    return '';
  };

  it('normalises a domain typed as a URL, and records what it issued', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kwf-licence-'));
    try {
      const out = signIn(dir, ['--tier', 'business', '--domains', 'https://Acme.com/app,acme.io.']);
      expect(out).toContain('"acme.com"');
      expect(out).toContain('"acme.io"');
      const record = JSON.parse(readFileSync(join(dir, 'issued-licences.jsonl'), 'utf8').trim());
      expect(record).toMatchObject({ customer: 'Acme', domains: ['acme.com', 'acme.io'] });
      expect(record.fingerprint).toMatch(/^[0-9a-f]{16}$/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuses a flag where a value should be, a wildcard, and one the shell expanded', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kwf-licence-'));
    try {
      expect(failure(() => signIn(dir, ['--tier', '--domains', 'acme.com']))).toMatch(/--tier needs a value/);
      expect(failure(() => signIn(dir, ['--tier', 'enterprise', '--domains', '*']))).toMatch(/No wildcard/);
      expect(failure(() => signIn(dir, ['--tier', 'enterprise', '--domains', '*.acme.com']))).toMatch(/No wildcard/);
      writeFileSync(join(dir, 'notes.txt'), '');
      expect(failure(() => signIn(dir, ['--tier', 'enterprise', '--domains', 'notes.txt,private.pem']))).toMatch(/shell expand/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('writes subdomains and previews, which don’t count against the tier’s domains, and refuses previews that aren’t preview hosts', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kwf-licence-'));
    try {
      const out = signIn(dir, ['--tier', 'business', '--domains', 'acme.com,acme.io,acme.dev', '--subdomains', '--previews', 'acme.vercel.app,https://Acme-Site.netlify.app/,acme.pages.dev']);
      const payload = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
      expect(payload).toMatchObject({ v: 2, tier: 'business', domains: ['acme.com', 'acme.io', 'acme.dev'], subdomains: true, previews: ['acme.vercel.app', 'acme-site.netlify.app', 'acme.pages.dev'] });
      expect(Object.keys(payload)).toEqual(['v', 'kid', 'customer', 'tier', 'domains', 'subdomains', 'previews', 'issued', 'updatesUntil']);
      expect(failure(() => signIn(dir, ['--tier', 'startup', '--domains', 'acme.com', '--previews', 'staging.acme.com']))).toMatch(/--previews takes a project's host/);
      expect(failure(() => signIn(dir, ['--tier', 'startup', '--domains', 'acme.com', '--previews', 'a.b.vercel.app']))).toMatch(/--previews takes/);
      // No more previews than domains, and never more than 5: StartUp's one domain gets one.
      expect(signIn(dir, ['--tier', 'startup', '--domains', 'acme.com', '--previews', 'acme.vercel.app'])).toContain('"acme.vercel.app"');
      expect(failure(() => signIn(dir, ['--tier', 'startup', '--domains', 'acme.com', '--previews', 'a.vercel.app,b.vercel.app']))).toMatch(/1 domain\(s\), so at most 1 preview\(s\); 2 given/);
      expect(failure(() => signIn(dir, ['--tier', 'business', '--domains', 'acme.com,acme.io', '--previews', 'a.vercel.app,b.vercel.app,c.vercel.app']))).toMatch(/2 domain\(s\), so at most 2 preview\(s\)/);
      const six = ['a', 'b', 'c', 'd', 'e', 'f'];
      expect(failure(() => signIn(dir, ['--tier', 'enterprise', '--domains', six.map((d) => `${d}.com`).join(','), '--previews', six.map((d) => `${d}.vercel.app`).join(',')]))).toMatch(/6 domain\(s\), so at most 5 preview\(s\); 6 given/);
      expect(failure(() => signIn(dir, ['--tier', 'startup', '--domains', 'acme.com,acme.io']))).toMatch(/allows 1 domain/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('allows customDomains only on a Forms or Suite Enterprise key, or a Workflow SaaS or OEM one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kwf-licence-'));
    try {
      for (const ok of [['--tier', 'enterprise'], ['--product', 'suite', '--tier', 'enterprise'], ['--product', 'workflow', '--tier', 'saas'], ['--product', 'workflow', '--tier', 'oem']]) {
        expect(signIn(dir, [...ok, '--domains', 'acme.com', '--allow', 'customDomains'])).toContain('"customDomains"');
      }
      for (const no of [['--tier', 'business'], ['--tier', 'startup'], ['--product', 'suite', '--tier', 'business'], ['--product', 'workflow', '--tier', 'internal']]) {
        expect(failure(() => signIn(dir, [...no, '--domains', 'acme.com', '--allow', 'customDomains'])), no.join(' ')).toMatch(/customDomains is for/);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the release date in the build (BLD-20)', () => {
  it('is fixed into the bundle when it is built', async () => {

    const dist = join(__dirname, '..', '..', 'dist');
    if (!existsSync(join(dist, 'index.js'))) throw new Error('dist/index.js is missing — build @kraftwizard/forms-builder first');
    // In the entry or a chunk it shares with the panels that load later.
    const code = readdirSync(dist).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(dist, f), 'utf8')).join('\n');
    expect(code).toMatch(/RELEASE_DATE = [^;]*"\d{4}-\d{2}-\d{2}"/);
  });
});

describe('preview hosts and fully qualified names (BLD-22)', () => {
  const acme = (previews?: string[]) => makeKey({ customer: 'Acme', tier: 'startup', domains: ['acme.com'], ...(previews ? { previews } : {}), issued: '2026-01-01', updatesUntil: '2027-01-01' });

  it.each([
    ['acme.vercel.app', 'acme.vercel.app'], ['acme.vercel.app', 'acme-git-main-acme.vercel.app'], ['acme.vercel.app', 'acme-x.vercel.app'],
    ['acme.netlify.app', 'acme.netlify.app'], ['acme.netlify.app', 'deploy-preview-42--acme.netlify.app'], ['acme.netlify.app', 'x--acme.netlify.app'],
    ['acme.pages.dev', 'acme.pages.dev'], ['acme.pages.dev', 'abc123.acme.pages.dev'], ['acme.pages.dev', 'x.acme.pages.dev'],
  ])('a key listing the preview %s covers %s', async (preview, host) => {
    expect((await verify(await acme([preview]), host)).state).toBe('licensed');
  });

  it('a preview host is covered only when the key lists its project, never by name', async () => {
    for (const host of ['acme-git-main-acme.vercel.app', 'deploy-preview-42--acme.netlify.app', 'abc123.acme.pages.dev']) {
      expect((await verify(await acme(), host)).state, host).toBe('unlicensed');
    }
    const listed = await acme(['acme.vercel.app', 'acme.netlify.app', 'acme.pages.dev']);
    for (const host of ['other-git-main-x.vercel.app', 'deploy-preview-1--other.netlify.app', 'abc.other.pages.dev', 'xacme.vercel.app', 'acmecorp.vercel.app', 'acme--x.netlify.app', 'x-acme.netlify.app', 'acme.x.pages.dev', 'a.acme-x.vercel.app', 'acme.vercel.app.evil.com', 'x--acme.netlify.app.evil.com', 'x.acme.pages.dev.evil.com']) {
      expect((await verify(listed, host)).state, host).toBe('unlicensed');
    }
    // An entry that isn't a preview project's host covers nothing, even itself.
    expect((await verify(await acme(['staging.acme.io']), 'staging.acme.io')).state).toBe('unlicensed');
  });

  it('a preview host still needs a key', async () => {
    expect((await verify(undefined, 'acme.vercel.app')).state).toBe('unlicensed');
  });

  it('a hostname with a trailing dot is the same host', async () => {
    expect((await verify(await acme(), 'acme.com.')).state).toBe('licensed');
    expect(isExemptOrigin('localhost.')).toBe(true);
  });
});

describe('products', () => {
  const payload = (product?: string) => ({ customer: 'Acme', tier: 'business', domains: ['acme.com'], issued: '2026-01-01', updatesUntil: '2099-01-01', ...(product ? { product } : {}) });

  it('a key without a product is a Forms key, as every key issued before products was', async () => {
    expect((await verify(await makeKey(payload()), 'acme.com')).state).toBe('licensed');
    expect((await verifyLicense(await makeKey(payload()), 'acme.com', 'workflow', { publicKeys: own() })).state).toBe('unlicensed');
  });

  it('a Workflow key does not unlock the Forms builder', async () => {
    const result = await verify(await makeKey(payload('workflow')), 'acme.com');
    expect(result).toEqual({ state: 'unlicensed', reason: 'Licence is for KraftWizard Workflow, not Forms' });
  });

  it('a Workflow key unlocks the workflow builder, and a Suite key both', async () => {
    const asWorkflow = (key: string) => verifyLicense(key, 'acme.com', 'workflow', { publicKeys: own() });
    expect((await asWorkflow(await makeKey(payload('workflow')))).state).toBe('licensed');
    expect((await asWorkflow(await makeKey(payload('suite')))).state).toBe('licensed');
    expect((await verify(await makeKey(payload('suite')), 'acme.com')).state).toBe('licensed');
  });
});

describe('hosts (G-34)', () => {
  const key = (extra: Record<string, unknown> = {}, domains = ['acme.com']) => makeKey({ customer: 'Acme', tier: 'saas', product: 'workflow', domains, issued: '2026-01-01', updatesUntil: '2099-01-01', ...extra });
  const check = async (k: string, host: Parameters<typeof verifyLicense>[1]) => (await verifyLicense(k, host, 'workflow', testPublicKey)).state;

  it('covers the previews it lists, for the workflow builder too', async () => {
    const acme = await key({ previews: ['brand-site.netlify.app'] });
    expect(await check(acme, 'deploy-preview-3--brand-site.netlify.app')).toBe('licensed');
    expect(await check(acme, 'deploy-preview-3--acme.netlify.app')).toBe('unlicensed');
  });

  it('takes the product explicitly', async () => {
    const forms = await makeKey({ customer: 'Acme', tier: 'business', domains: ['acme.com'], issued: '2026-01-01', updatesUntil: '2099-01-01' });
    expect((await verifyLicense(forms, 'acme.com', 'forms', testPublicKey)).state).toBe('licensed');
    expect((await verifyLicense(forms, 'acme.com', 'workflow', testPublicKey)).state).toBe('unlicensed');
  });

  it('covers tenants’ custom domains when the key allows them', async () => {
    expect(await check(await key({ allow: ['customDomains'] }), 'automations.tenant.io')).toBe('licensed');
    expect(await check(await key(), 'automations.tenant.io')).toBe('unlicensed');
  });

  it('covers a page opened from a file, and an Electron app, when the key allows it', async () => {
    const file = { hostname: '', protocol: 'file:' };
    const electron = { hostname: 'app', protocol: 'app:', electron: true };
    expect(await check(await key({ allow: ['file'] }), file)).toBe('licensed');
    expect(await check(await key({ allow: ['electron'] }), electron)).toBe('licensed');
    const plain = await key();
    expect(await verifyLicense(plain, file, 'workflow', testPublicKey)).toEqual({ state: 'unlicensed', reason: 'Licence does not cover pages opened from a file' });
    expect(await verifyLicense(plain, electron, 'workflow', testPublicKey)).toEqual({ state: 'unlicensed', reason: 'Licence does not cover Electron apps' });
    // Electron loading the licensed domain is just that domain.
    expect(await check(plain, { hostname: 'acme.com', protocol: 'https:', electron: true })).toBe('licensed');
  });

  it('reads the current page’s host, protocol and Electron', () => {
    expect(currentHost({ location: { hostname: 'acme.com', protocol: 'https:' }, navigator: { userAgent: 'Mozilla/5.0 Electron/30.0.0' } })).toEqual({ hostname: 'acme.com', protocol: 'https:', electron: true });
    expect(currentHost({})).toEqual({ hostname: '', protocol: '', electron: false });
  });
});

