const { siteConfig } = require('../site-kit/next.cjs');

/**
 * The KraftWizard Workflow site, on the config the two product sites share
 * (packages/site-kit/next.cjs: the security headers, the workspace root, the
 * TypeScript sources), compiling the workflow packages and the forms packages
 * the editor draws its settings with from their sources (tsconfig.json's
 * paths), so the site always shows the code in this repository.
 */
module.exports = siteConfig({
  transpilePackages: [
    '@kraftwizard/workflow-core',
    '@kraftwizard/workflow-builder',
    '@kraftwizard/forms-core',
    '@kraftwizard/forms-components',
    '@kraftwizard/expressions',
  ],
});
