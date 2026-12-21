const { siteConfig } = require('../site-kit/next.cjs');

/**
 * The KraftWizard Forms site, on the config the two product sites share
 * (packages/site-kit/next.cjs: the security headers, the workspace root, the
 * TypeScript sources), compiling the forms packages from their sources
 * (tsconfig.json's paths).
 */
module.exports = siteConfig({
  transpilePackages: [
    '@kraftwizard/forms-core',
    '@kraftwizard/forms-components',
    '@kraftwizard/forms-builder',
    '@kraftwizard/forms-themes',
    '@kraftwizard/expressions',
    '@kraftwizard/sanitize-dompurify',
  ],
});
