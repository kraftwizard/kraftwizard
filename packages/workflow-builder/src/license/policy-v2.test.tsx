// @vitest-environment-options { "url": "https://app.acme.com/flows" }
/**
 * Licence policy v2 as the workflow builder sees it: the shared check
 * (`sdk/shared/license`), loaded lazily as in the editor, run, the run list
 * and the inspector, with a throwaway signing key in place of the vendor's.
 *
 * - No wildcard: `*` covers nothing. A domain covers its subdomains only with `subdomains: true`.
 * - Preview hosts are listed in the key (`previews`), for Vercel, Netlify and Cloudflare Pages.
 * - Past `updatesUntil` a newer version stays licensed: no watermark, one console
 *   warning, printed by the lazily loaded check, so nothing is added up front.
 * - Every key is `v: 2` and names its signing key.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createHash, webcrypto } from 'node:crypto';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { LicenseWatermark, useLicense, verifyLicense } from './index';

const ring = vi.hoisted(() => ({ spki: '', kid: '', release: '2026-11-19' }));

vi.mock('../../../../shared/license/verify', async (original) => {
  const m = await original<typeof import('../../../../shared/license/verify')>();
  return { ...m, verifyLicense: (key: string | undefined, host: string, product: 'forms' | 'workflow') => m.verifyLicense(key, host, product, { publicKeys: { [ring.kid]: ring.spki }, releaseDate: ring.release }) };
});

const b64url = (bytes: ArrayBuffer | Uint8Array) => Buffer.from(bytes as ArrayBuffer).toString('base64url');
let signing: CryptoKey;

beforeAll(async () => {
  const pair = (await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  signing = pair.privateKey;
  ring.spki = Buffer.from(await webcrypto.subtle.exportKey('spki', pair.publicKey)).toString('base64');
  ring.kid = createHash('sha256').update(ring.spki).digest('hex').slice(0, 16);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A signed key: v2, naming the test key, for Workflow on `acme.com` with updates until 2027 unless the fields say otherwise. */
async function key(fields: Record<string, unknown> = {}) {
  const payload = { v: 2, kid: ring.kid, customer: 'Acme', product: 'workflow', tier: 'internal', domains: ['acme.com'], updatesUntil: '2027-11-19', issued: '2026-11-19', ...fields };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const signature = await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signing, bytes);
  return `${b64url(bytes)}.${b64url(signature)}`;
}

/** What the editor, run list and inspector draw: the hook and the watermark. */
function Probe({ licenseKey }: { licenseKey: string }) {
  const status = useLicense(licenseKey);
  return (
    <>
      <span data-testid="state">{status.state === 'licensed' ? `licensed${status.warning ? ` ${status.warning}` : ''}` : status.state}</span>
      <LicenseWatermark status={status} label="Unlicensed · evaluation" />
    </>
  );
}

async function shown(licenseKey: string) {
  render(<Probe licenseKey={licenseKey} />);
  await waitFor(() => expect(screen.getByTestId('state').textContent).not.toBe('checking'));
  return { state: screen.getByTestId('state').textContent, watermark: screen.queryByText('Unlicensed · evaluation') };
}

describe('licence policy v2 in the workflow builder', () => {
  it('after updatesUntil, stays licensed with no watermark and warns once, from the lazily loaded check', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const lapsed = await key({ domains: ['app.acme.com'], updatesUntil: '2026-06-30' });
    expect(await shown(lapsed)).toEqual({ state: 'licensed updates_lapsed', watermark: null });
    cleanup();
    // A second editor, run list or inspector on the page: no second warning.
    expect(await shown(lapsed)).toEqual({ state: 'licensed updates_lapsed', watermark: null });
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0][0]).toBe(
      '[KraftWizard] Your KraftWizard Workflow licence covers versions released until 2026-06-30; this version was released on 2026-11-19. It stays licensed, with no watermark. Renew for updates: https://workflow.kraftwizard.com/pricing'
    );
  });

  it('covers a subdomain only with subdomains: true, and the listed domain either way', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await shown(await key({ domains: ['acme.com'] }))).toMatchObject({ state: 'unlicensed' });
    expect(screen.getByRole('status').textContent).toBe('Unlicensed · evaluation');
    expect(warn.mock.calls[0][0]).toContain('Licence does not cover app.acme.com');
    cleanup();
    expect(await shown(await key({ domains: ['acme.com'], subdomains: true }))).toEqual({ state: 'licensed', watermark: null });
    cleanup();
    expect(await shown(await key({ domains: ['app.acme.com'] }))).toEqual({ state: 'licensed', watermark: null });
  });

  it('refuses a wildcard, a v1 key and a Forms key, with the watermark', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const fields of [{ domains: ['*'] }, { domains: ['*.acme.com'] }, { v: 1 }, { product: 'forms', tier: 'business' }]) {
      const { state, watermark } = await shown(await key(fields));
      expect([fields, state]).toEqual([fields, 'unlicensed']);
      expect(watermark).not.toBeNull();
      cleanup();
    }
  });

  it('covers the preview hosts the key lists, and no others (verifyLicense from the package)', async () => {
    const k = await key({ previews: ['acme.vercel.app', 'acme.netlify.app', 'acme.pages.dev'] });
    for (const host of ['acme.vercel.app', 'acme-git-main-team.vercel.app', 'deploy-preview-42--acme.netlify.app', 'f00d.acme.pages.dev']) {
      expect([host, (await verifyLicense(k, host, 'workflow')).state]).toEqual([host, 'licensed']);
    }
    for (const host of ['acmecorp.vercel.app', 'other.vercel.app', 'acme.vercel.app.evil.com', 'acme.netlify.app.example.com']) {
      expect([host, (await verifyLicense(k, host, 'workflow')).state]).toEqual([host, 'unlicensed']);
    }
    // A preview named for a licensed domain is no longer covered unless the key lists it.
    expect((await verifyLicense(await key(), 'acme-git-main.vercel.app', 'workflow')).state).toBe('unlicensed');
  });
});
