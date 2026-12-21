import { defineConfig } from 'tsup';
import { readFileSync } from 'node:fs';
import { baseConfig } from '../../tsup.base';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// No `"use client"` banner: the runtime runs on servers, and the format
// helpers are pure functions safe anywhere.
export default defineConfig({
  ...baseConfig,
  // ./steps calls outside services and is server-only; the editor imports
  // only the main entry, so it never bundles a handler (EMB-17).
  entry: { index: 'src/index.ts', runtime: 'src/runtime-entry/index.ts', git: 'src/git/index.ts', ops: 'src/ops/index.ts', mcp: 'src/mcp/index.ts', partners: 'src/partners/index.ts', sandbox: 'src/sandbox/index.ts', 'sandbox-runner': 'src/sandbox/runner.ts', steps: 'src/steps-external/index.ts', postgres: 'src/postgres/index.ts', webhooks: 'src/webhooks/index.ts', testing: 'src/testing/index.ts' },
  // Recorded on every run (INS-09).
  define: { __KW_CORE_VERSION__: JSON.stringify(version) },
});
