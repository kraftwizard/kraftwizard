import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  test: {
    // Per-file `@vitest-environment jsdom` opts the component tests in; the
    // store and path helpers stay on the cheaper node environment.
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
  resolve: {
    alias: {
      '@kraftwizard/forms-core/locales': resolve(__dirname, '../core/src/locales/index.ts'),
      '@kraftwizard/forms-core': resolve(__dirname, '../core/src/index.ts'),
      '@kraftwizard/forms-components': resolve(__dirname, '../components/src/index.ts'),
    },
  },
});
