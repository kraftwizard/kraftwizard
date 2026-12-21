import { afterEach, describe, it, expect, vi } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

/**
 * The demo site's own basics (DOC-07 onward). It has no test suite of its
 * own, so its files are checked from here.
 */

const APP = join(__dirname, '..', '..', '..', 'demo', 'src', 'app');
/** The kit both product sites share: their routes, config and headers. */
const KIT = join(__dirname, '..', '..', '..', 'site-kit');
const read = (path: string) => readFileSync(join(APP, path), 'utf8');
const routes = readdirSync(APP).filter((dir) => existsSync(join(APP, dir, 'page.tsx')));

describe('search basics (DOC-07)', () => {
  it.each(routes)('/%s has its own title, description and canonical URL', (route) => {
    // Every page is a client component, so all routes shared one title.
    const layout = read(`${route}/layout.tsx`);
    expect(layout).toMatch(/title: '/);
    expect(layout).toMatch(/description: '/);
    expect(layout).toContain(`canonical: '/${route}'`);
  });

  it('declares a base URL, a sitemap of every route, robots and an icon', () => {
    expect(read('layout.tsx')).toContain('metadataBase');
    // The routes come from the kit both sites share; each page this site has is in them.
    expect(read('sitemap.ts')).toMatch(/export \{ sitemap as default \} from '@kraftwizard\/site-kit\/routes'/);
    expect(read('robots.ts')).toMatch(/export \{ robots as default \} from '@kraftwizard\/site-kit\/routes'/);
    const pages = readFileSync(join(KIT, 'src', 'products.ts'), 'utf8');
    for (const route of routes) expect(pages).toContain(`href: '/${route}'`);
    expect(readFileSync(join(KIT, 'src', 'routes.ts'), 'utf8')).toMatch(/export function sitemap\(\)[\s\S]*PAGES\.map/);
    expect(existsSync(join(APP, 'icon.svg'))).toBe(true);
  });
});

describe('security headers (DOC-08)', () => {
  // The site claimed a strict CSP and sent no security headers at all. The
  // headers live in the config both sites share, which the site's own uses.
  const require = createRequire(import.meta.url);
  type Header = { key: string; value: string };
  const kit = require(join(KIT, 'next.cjs')) as {
    contentSecurityPolicy: (site?: { tls?: boolean }) => string;
    securityHeaders: (site?: { tls?: boolean }) => Header[];
    servedOverTls: (siteUrl?: string) => boolean;
    siteConfig: (site?: { transpilePackages?: string[] }) => {
      poweredByHeader?: boolean;
      headers: () => Promise<Array<{ source: string; headers: Header[] }>>;
    };
  };
  const policyOf = (headers: Header[]) => headers.find((header) => header.key === 'Content-Security-Policy')?.value;

  afterEach(() => vi.unstubAllEnvs());

  it.each([true, false])('sends a CSP without unsafe-eval, and the usual hardening headers (TLS: %s)', (tls) => {
    expect(readFileSync(join(APP, '..', '..', 'next.config.js'), 'utf8')).toMatch(/require\('\.\.\/site-kit\/next\.cjs'\)[\s\S]*siteConfig\(/);
    const csp = kit.contentSecurityPolicy({ tls });
    expect(csp).not.toContain('unsafe-eval');
    for (const directive of ["object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'"]) expect(csp).toContain(directive);
    const headers = kit.securityHeaders({ tls });
    const keys = headers.map((header) => header.key);
    for (const header of ['Content-Security-Policy', 'Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy']) {
      expect(keys).toContain(header);
    }
    expect(policyOf(headers)).toBe(csp);
    expect(kit.siteConfig().poweredByHeader).toBe(false);
  });

  // WebKit applies upgrade-insecure-requests to http://localhost as well, so
  // on the e2e runs' plain-HTTP server Safari asked for every script,
  // stylesheet and font over https and drew nothing.
  it('upgrades insecure requests only on a site served over TLS', () => {
    expect(kit.contentSecurityPolicy({ tls: true })).toMatch(/; upgrade-insecure-requests$/);
    expect(kit.contentSecurityPolicy({ tls: false })).not.toContain('upgrade-insecure-requests');
    expect(kit.servedOverTls('https://forms.kraftwizard.com')).toBe(true);
    for (const url of ['http://localhost:3100', 'http://forms.kraftwizard.com', '']) expect(kit.servedOverTls(url)).toBe(false);
    // With no URL given, it reads the deployment's.
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://workflow.kraftwizard.com');
    expect(kit.servedOverTls()).toBe(true);
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost:4189');
    expect(kit.servedOverTls()).toBe(false);
  });

  it.each([
    ['https://forms.kraftwizard.com', true],
    ['http://localhost:3100', false],
    ['', false],
  ])('a production build with NEXT_PUBLIC_SITE_URL=%j sends the policy for TLS: %s', async (siteUrl, tls) => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', siteUrl);
    const [route] = await kit.siteConfig().headers();
    expect(route.source).toBe('/:path*');
    expect(route.headers).toEqual(kit.securityHeaders({ tls }));
    expect(policyOf(route.headers)?.includes('upgrade-insecure-requests')).toBe(tls);
  });

  it('sends no security headers outside production, where fast refresh needs eval', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(await kit.siteConfig().headers()).toEqual([]);
  });
});
