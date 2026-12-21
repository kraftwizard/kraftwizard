import { defineConfig } from 'tsup';
import { baseConfig } from '../../tsup.base';

// No `"use client"` banner: this is pure logic with no React, and it is safe to
// evaluate an expression during server rendering.
export default defineConfig({
  ...baseConfig,
  entry: { index: 'src/index.ts', checks: 'src/checks.ts' },
});
