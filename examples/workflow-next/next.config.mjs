// Resolves the KraftWizard packages to their sources in this repository, so
// the example runs without publishing them. In your app, install
// @kraftwizard/workflow-builder and @kraftwizard/workflow-core and delete
// everything here but `{}`: the published editor carries its own "use client".
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const packages = resolve(here, '../../packages');

const sources = {
  '@kraftwizard/workflow-builder/styles.css$': resolve(packages, 'workflow-builder/dist/styles.css'),
  '@kraftwizard/workflow-builder$': resolve(packages, 'workflow-builder/src/index.ts'),
  '@kraftwizard/workflow-core$': resolve(packages, 'workflow-core/src/index.ts'),
  '@kraftwizard/workflow-core/runtime$': resolve(packages, 'workflow-core/src/runtime-entry/index.ts'),
  '@kraftwizard/workflow-core/ops$': resolve(packages, 'workflow-core/src/ops/index.ts'),
  '@kraftwizard/forms-core$': resolve(packages, 'core/src/index.ts'),
  '@kraftwizard/forms-components$': resolve(packages, 'components/src/index.ts'),
  '@kraftwizard/expressions$': resolve(packages, 'expressions/src/index.ts'),
};

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Compile the TypeScript sources outside this folder.
  experimental: { externalDir: true },
  outputFileTracingRoot: resolve(here, '../..'),
  webpack(config) {
    config.resolve.alias = { ...config.resolve.alias, ...sources };
    return config;
  },
};

export default nextConfig;
