const path = require('path');

/**
 * The product sites' Next.js config: KraftWizard Forms (packages/demo) and
 * KraftWizard Workflow (packages/workflow-demo). A site's next.config.js is
 * `siteConfig({ transpilePackages })`, naming the packages it compiles from
 * their sources (its tsconfig.json's paths).
 *
 * The security headers' CSP has no 'unsafe-eval': nothing either product
 * runs becomes code — computed fields and workflow expressions go through
 * interpreters — and these sites are the proof. Inline scripts are allowed
 * because the pages are prerendered and Next.js inlines its RSC payload and
 * the theme script in them; a nonce needs every page rendered per request.
 * Production only — development's fast refresh uses eval.
 *
 * `upgrade-insecure-requests` only on a site served over TLS. WebKit applies
 * it to http://localhost too, where Chromium and Firefox exempt localhost, so
 * on a plain-HTTP server — `next start` in the e2e runs — Safari re-requested
 * every script, stylesheet and font over https and drew nothing. A deployment
 * says it is on TLS with an https NEXT_PUBLIC_SITE_URL, which it sets anyway
 * for the canonical URLs and social cards; read when the site is built.
 */
const servedOverTls = (siteUrl = process.env.NEXT_PUBLIC_SITE_URL) => /^https:\/\//i.test(siteUrl ?? '');

/** @param {{ tls?: boolean }} [site] */
function contentSecurityPolicy({ tls = servedOverTls() } = {}) {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(tls ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

/** @param {{ tls?: boolean }} [site] */
function securityHeaders({ tls = servedOverTls() } = {}) {
  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy({ tls }) },
    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  ];
}

/**
 * @param {{ transpilePackages?: string[] }} [site]
 * @returns {import('next').NextConfig}
 */
function siteConfig({ transpilePackages = [] } = {}) {
  return {
    reactStrictMode: true,

    // KW_SITE_DIST_DIR builds beside a running dev server, which shares `.next`.
    distDir: process.env.KW_SITE_DIST_DIR || '.next',

    // No `X-Powered-By: Next.js` advertising the stack.
    poweredByHeader: false,

    async headers() {
      if (process.env.NODE_ENV !== 'production') return [];
      return [{ source: '/:path*', headers: securityHeaders() }];
    },

    // The workspace root, so tracing finds the packages beside the site.
    outputFileTracingRoot: path.join(__dirname, '../..'),

    // The kit, and the site's packages, compiled from their sources.
    transpilePackages: ['@kraftwizard/site-kit', ...transpilePackages],

    webpack: (config) => {
      // TypeScript sources imported with a `.js` suffix resolve to the `.ts` file.
      config.resolve.extensionAlias = {
        '.js': ['.ts', '.tsx', '.js', '.jsx'],
        '.mjs': ['.mts', '.mjs'],
        '.cjs': ['.cts', '.cjs'],
      };
      return config;
    },

    experimental: {
      // Compile sources outside the site's folder: the kit and the packages.
      externalDir: true,
    },
  };
}

module.exports = { contentSecurityPolicy, securityHeaders, servedOverTls, siteConfig };
