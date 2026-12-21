import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Licences are bought and asked about on the account portal (licence portal,
 * phase 5): Buy goes to its `/buy`, Contact sales to its `/contact`, both from
 * the site kit's ACCOUNT_ORIGIN. The Buy buttons were `mailto:` links to
 * sales, and the prices were the old ones.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, '../src');
const KIT = join(HERE, '../../site-kit/src/products.ts');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}
const read = (f: string) => readFileSync(f, 'utf8');
const label = (f: string) => relative(join(HERE, '..'), f);
const HOME = join(SRC, 'app/page.tsx');
const PRICING = join(SRC, 'app/pricing/page.tsx');

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('the portal links', () => {
  it('go to account.kraftwizard.com by default', async () => {
    const kit = await import(KIT);
    expect(kit.ACCOUNT_ORIGIN).toBe('https://account.kraftwizard.com');
    expect(kit.buyUrl('startup')).toBe('https://account.kraftwizard.com/buy?product=forms&tier=startup');
    expect(kit.buyUrl('business')).toBe('https://account.kraftwizard.com/buy?product=forms&tier=business');
    expect(kit.contactUrl('forms', 'enterprise')).toBe('https://account.kraftwizard.com/contact?product=forms&tier=enterprise');
    expect(kit.contactUrl('suite')).toBe('https://account.kraftwizard.com/contact?product=suite');
  });

  it('give the nav a call to action for each product: Forms is bought, Workflow is Contact sales', async () => {
    const kit = await import(KIT);
    expect(kit.ctaFor('forms')).toEqual({ href: '/pricing', label: 'Buy a licence' });
    expect(kit.ctaFor('workflow')).toEqual({ href: 'https://account.kraftwizard.com/contact?product=workflow', label: 'Contact sales' });
  });

  it('go to the portal NEXT_PUBLIC_ACCOUNT_ORIGIN names at build time', async () => {
    vi.stubEnv('NEXT_PUBLIC_ACCOUNT_ORIGIN', 'https://account.staging.example/');
    const kit = await import(KIT);
    expect(kit.ACCOUNT_ORIGIN).toBe('https://account.staging.example');
    expect(kit.buyUrl('startup')).toBe('https://account.staging.example/buy?product=forms&tier=startup');
    expect(kit.contactUrl('workflow', 'oem')).toBe('https://account.staging.example/contact?product=workflow&tier=oem');
  });
});

describe('the forms site', () => {
  it.each([HOME, PRICING].map((f) => [label(f), f] as const))('%s: Buy StartUp and Business go to the portal, and Enterprise is Contact sales there', (_, file) => {
    const src = read(file);
    expect(src).toContain("buyUrl('startup')");
    expect(src).toContain("buyUrl('business')");
    expect(src).toContain("contactUrl('forms', 'enterprise')");
    expect(src).not.toMatch(/Buy Enterprise/u);
  });

  it.each(files(SRC).map((f) => [label(f), f] as const))('%s: no mailto: link, and none of the old prices', (_, file) => {
    const src = read(file);
    expect(src, 'a mailto: Buy button').not.toMatch(/mailto:/u);
    expect(src).not.toMatch(/\$999|\$2,499/u);
  });

  it('prices StartUp at $399 and Business at $799, with the renewal and upgrade, in the page and its description', () => {
    const pricing = read(PRICING);
    for (const price of ['$399', '$799', '$160', '$320', '$400']) expect(pricing).toContain(price);
    expect(read(join(SRC, 'app/pricing/layout.tsx'))).toMatch(/StartUp \$399, Business \$799/u);
    const home = read(HOME);
    for (const price of ["price: '$399'", "price: '$799'", "price: 'Contact sales'"]) expect(home).toContain(price);
  });

  it('says what the free version includes and that there are no refunds', () => {
    expect(read(PRICING)).toMatch(/We don&apos;t offer refunds\. The designer is fully usable for free, with a watermark/u);
    expect(read(HOME)).toMatch(/We don’t offer refunds\. The designer is fully usable for free, with a watermark/u);
  });

  it('has no wildcard domains and no evaluation badge left in its copy', () => {
    for (const file of files(SRC)) {
      const text = read(file).replace(/className="[^"]*"/gu, '');
      expect(text, label(file)).not.toMatch(/wildcards? (?:domains|included)|Wildcard domains|evaluation badge/iu);
    }
  });
});
