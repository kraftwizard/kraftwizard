import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  test: {
    // The store, engines and registry are pure logic — no DOM required.
    // Component tests live in @kraftwizard/forms-components and use jsdom there.
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.{test,spec}.*',
        'src/**/index.ts',
        // Type declarations. `schema.ts` is ~980 lines of interfaces with one
        // runtime function in it; v8 counts every declaration line as
        // uncovered, which drags the number down by ~25 points while measuring
        // nothing. Types are checked by `tsc`, not by tests.
        'src/types/**',
        'src/**/*.d.ts',
        // Re-exports only, like the index files.
        'src/server.ts',
      ],
      // Enforced on core only. A coverage number on 8k lines of presentational
      // components buys assertion-free tests written to satisfy the gate.
      //
      // Set just under what is actually achieved (93.0% / 84.8% as vitest 4
      // measures, counting more branches than 1.x did), not at an aspiration —
      // a threshold above the real number is a permanently red check that
      // everyone learns to ignore. Raise it as coverage rises; never lower it
      // to make a build pass.
      //
      // The public hooks carry floors of their own: they were exercised only
      // through the components package, and sat at 0–10 % here while the
      // total looked healthy (QA-02).
      thresholds: {
        lines: 92,
        branches: 84,
        'src/hooks/**': { lines: 87, branches: 71 },
        'src/a11y/**': { lines: 95, branches: 80 },
      },
    },
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
      // The entry the main one fetches Spanish and French from, on first use.
      '@kraftwizard/forms-core/locales': resolve(__dirname, './src/locales/index.ts'),
    },
  },
});
