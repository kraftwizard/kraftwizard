import type { MetadataRoute } from 'next';
import { PAGES, PRODUCTS, type ProductId } from './products';

/**
 * The metadata routes both sites serve: app/robots.ts, app/sitemap.ts and
 * app/manifest.ts re-export these. The site's own address comes from
 * `NEXT_PUBLIC_SITE_URL` in a deployment.
 */
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${SITE}/sitemap.xml` };
}

/** Every route of the site. */
export function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((page) => ({ url: `${SITE}${page.href === '/' ? '' : page.href}` }));
}

/** The web app manifest, with the brand icons from internal/brand/web (each site's public/). */
export function manifest(product: ProductId): MetadataRoute.Manifest {
  const { name } = PRODUCTS[product];
  return {
    name: `KraftWizard ${name}`,
    short_name: `KW ${name}`,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    theme_color: '#17151F',
    background_color: '#F6F5F2',
    display: 'standalone',
  };
}
