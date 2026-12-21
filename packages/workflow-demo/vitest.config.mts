import { defineConfig } from 'vitest/config';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The site's checks: its copy against the packages, its examples against
// validate(), its code samples against the published types. The packages
// resolve to their sources, as the site's own build does (tsconfig.json).
const packages = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Compiling every sample takes a while on a busy machine.
    testTimeout: 60_000,
  },
  resolve: {
    alias: {
      // The more specific entry first: an alias also matches what starts with it.
      '@kraftwizard/workflow-core/runtime': resolve(packages, 'workflow-core/src/runtime-entry/index.ts'),
      '@kraftwizard/workflow-core': resolve(packages, 'workflow-core/src/index.ts'),
      '@kraftwizard/expressions': resolve(packages, 'expressions/src/index.ts'),
    },
  },
});
