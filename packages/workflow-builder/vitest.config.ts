import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    // Room for the waits above (src/test/setup.ts) on a busy machine; a test that passes takes far less.
    testTimeout: 30_000,
    // Timing tests run alone (`npm run test:perf`): beside the other files' workers, a keystroke budget measures the machine's load.
    exclude: process.env.KW_PERF === '1' ? [] : ['src/**/*.perf.test.{ts,tsx}', '**/node_modules/**'],
  },
  resolve: {
    alias: {
      '@kraftwizard/forms-core/locales': resolve(__dirname, '../core/src/locales/index.ts'),
      '@kraftwizard/forms-core': resolve(__dirname, '../core/src/index.ts'),
      '@kraftwizard/forms-components': resolve(__dirname, '../components/src/index.ts'),
      '@kraftwizard/expressions': resolve(__dirname, '../expressions/src/index.ts'),
      // The more specific entry first: an alias also matches what starts with it.
      '@kraftwizard/workflow-core/runtime': resolve(__dirname, '../workflow-core/src/runtime-entry/index.ts'),
      '@kraftwizard/workflow-core/ops': resolve(__dirname, '../workflow-core/src/ops/index.ts'),
      // `./steps` is the steps-external folder; the rest are folders of their own name.
      '@kraftwizard/workflow-core/steps': resolve(__dirname, '../workflow-core/src/steps-external/index.ts'),
      ...Object.fromEntries(['postgres', 'webhooks', 'testing', 'partners', 'mcp', 'git', 'sandbox'].map((e) => [`@kraftwizard/workflow-core/${e}`, resolve(__dirname, `../workflow-core/src/${e}/index.ts`)])),
      '@kraftwizard/workflow-core': resolve(__dirname, '../workflow-core/src/index.ts'),
    },
  },
});
