/**
 * @kraftwizard/site-kit — the chrome and design kit the two product sites
 * share: KraftWizard Forms (packages/demo) and KraftWizard Workflow
 * (packages/workflow-demo). Private; never published.
 *
 * A site wraps its root layout in `<ThemeProvider>` and `<SiteProvider
 * product>`, imports `@kraftwizard/site-kit/kit.css` before its own
 * stylesheet, and builds its pages from `<SitePage>`. Its Next.js config is
 * `siteConfig()` from `@kraftwizard/site-kit/next`, its tsconfig extends
 * `tsconfig.site.json`, and its robots, sitemap and manifest routes come from
 * `@kraftwizard/site-kit/routes`.
 */
export { BrandMark } from './BrandMark';
export { CodeBlock } from './CodeBlock';
export { CopyButton } from './CopyButton';
export { DocsLayout } from './DocsLayout';
export { highlight, highlightCode, highlightJson, highlightShell, type CodeLang } from './highlight';
export { Icon, IconSprite, type IconName } from './Icon';
export { ICON_NAMES, ICON_SPRITE } from './iconSprite';
export { ACCOUNT_ORIGIN, buyUrl, contactUrl, CTA, ctaFor, PAGES, PRODUCT_LINKS, PRODUCTS, SALES_EMAIL, isCurrent, type LicenceProduct, type Product, type ProductId, type SelfServeTier } from './products';
export { Reveal } from './Reveal';
export { ScrollArea } from './ScrollArea';
export { SiteFooter } from './SiteFooter';
export { SiteNav } from './SiteNav';
export { SitePage } from './SitePage';
export { SiteProvider, useProduct } from './SiteContext';
export { THEME_STORAGE_KEY, ThemeProvider, themeInitScript, useTheme, type ResolvedTheme, type Theme } from './ThemeContext';
export { useReveal } from './useReveal';
