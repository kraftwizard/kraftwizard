import type { IconName } from './iconSprite';

/**
 * The two developer products, as the shared nav, footer and Products menu
 * name them (the design kit's KWSite.mount products). Each site says which
 * one it is with `<SiteProvider product>`.
 */
export type ProductId = 'forms' | 'workflow';

export interface Product {
  id: ProductId;
  name: string;
  /** The product's site, as the footer prints it. */
  domain: string;
  url: string;
  icon: IconName;
  /** The kit's colour family: `--kw-forms…` or `--kw-flow…`. */
  tone: 'forms' | 'flow';
  /** One line in the Products menu. */
  blurb: string;
  /** The announcement over the nav, pointing at the hosted app. */
  announce: { pill: string; text: string; link: string };
}

export const PRODUCTS: Record<ProductId, Product> = {
  forms: {
    id: 'forms',
    name: 'Forms',
    domain: 'forms.kraftwizard.com',
    url: 'https://forms.kraftwizard.com',
    icon: 'form',
    tone: 'forms',
    blurb: 'An MIT form renderer and a commercial form builder',
    announce: { pill: 'No code?', text: 'Want forms without writing any code?', link: 'Build them in KraftWizard' },
  },
  workflow: {
    id: 'workflow',
    name: 'Workflow',
    domain: 'workflow.kraftwizard.com',
    url: 'https://workflow.kraftwizard.com',
    icon: 'workflow',
    tone: 'flow',
    blurb: 'An embeddable workflow editor and an MIT runtime',
    announce: { pill: 'No code?', text: 'Want automations without running anything yourself?', link: 'KraftWizard hosts them for you' },
  },
};

/** The site's pages, in the order the nav and footer list them: the same on both sites. */
export const PAGES = [
  { href: '/', label: 'Home' },
  { href: '/builder', label: 'Builder' },
  { href: '/docs', label: 'Docs' },
  { href: '/examples', label: 'Examples' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/changelog', label: 'Changelog' },
] as const;

/** The KraftWizard products' addresses. */
export const PRODUCT_LINKS = {
  forms: PRODUCTS.forms.url,
  workflow: PRODUCTS.workflow.url,
  app: 'https://app.kraftwizard.com',
} as const;


export const SALES_EMAIL = 'sales@kraftwizard.com';

/** Set by Next at build time; absent in a plain Node run. */
declare const process: { env: Record<string, string | undefined> };

/**
 * The account portal, where licences are bought, managed and asked about:
 * `NEXT_PUBLIC_ACCOUNT_ORIGIN` at build time (a staging portal, say), else
 * account.kraftwizard.com.
 */
export const ACCOUNT_ORIGIN = (process.env.NEXT_PUBLIC_ACCOUNT_ORIGIN || 'https://account.kraftwizard.com').replace(/\/+$/, '');

/** What a licence is for, as the portal's links name it. */
export type LicenceProduct = 'forms' | 'workflow' | 'suite';

/** The tiers bought on the portal: Forms StartUp and Business. Every other licence is Contact sales. */
export type SelfServeTier = 'startup' | 'business';

/** Buying a licence on the portal: Forms StartUp or Business. */
export function buyUrl(tier: SelfServeTier, product: 'forms' = 'forms'): string {
  return `${ACCOUNT_ORIGIN}/buy?${new URLSearchParams({ product, tier }).toString()}`;
}

/** Asking sales about a licence on the portal: Forms Enterprise, any Workflow tier, Suite or OEM. */
export function contactUrl(product: LicenceProduct, tier?: string): string {
  return `${ACCOUNT_ORIGIN}/contact?${new URLSearchParams(tier ? { product, tier } : { product }).toString()}`;
}

export function isCurrent(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/** The nav's call to action: Forms licences are bought, so its pricing page; every Workflow licence is Contact sales, on the portal. */
export const CTA = { href: '/pricing', label: 'Buy a licence' } as const;

/** The nav's call to action for this site's product. */
export function ctaFor(product: ProductId): { href: string; label: string } {
  return product === 'workflow' ? { href: contactUrl('workflow'), label: 'Contact sales' } : CTA;
}
