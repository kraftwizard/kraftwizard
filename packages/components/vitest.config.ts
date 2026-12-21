import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    // The CSS import in the barrel is not relevant to behaviour under test.
    css: false,
  },
  resolve: {
    alias: {
      // The more specific entry first: an alias also matches what starts with it.
      '@kraftwizard/forms-core/server/validate': resolve(__dirname, '../core/src/server/validate.ts'),
      '@kraftwizard/forms-core/server': resolve(__dirname, '../core/src/server.ts'),
      '@kraftwizard/forms-core/locales': resolve(__dirname, '../core/src/locales/index.ts'),
      '@kraftwizard/forms-core': resolve(__dirname, '../core/src/index.ts'),
    },
  },
});
