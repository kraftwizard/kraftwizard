// Resolves the KraftWizard packages to their sources in this repository, so
// the example runs without publishing them. In your app, install
// @kraftwizard/workflow-builder and @kraftwizard/workflow-core and keep only
// `plugins: [react()]`.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const packages = resolve(import.meta.dirname, '../../packages');
const source = (name: string, path: string) => ({ find: new RegExp(`^${name.replace(/[/.]/g, '\\$&')}$`), replacement: resolve(packages, path) });

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      source('@kraftwizard/workflow-builder/styles.css', 'workflow-builder/dist/styles.css'),
      source('@kraftwizard/workflow-builder', 'workflow-builder/src/index.ts'),
      source('@kraftwizard/workflow-core', 'workflow-core/src/index.ts'),
      source('@kraftwizard/workflow-core/runtime', 'workflow-core/src/runtime-entry/index.ts'),
      source('@kraftwizard/workflow-core/ops', 'workflow-core/src/ops/index.ts'),
      source('@kraftwizard/forms-core', 'core/src/index.ts'),
      source('@kraftwizard/forms-components', 'components/src/index.ts'),
      source('@kraftwizard/expressions', 'expressions/src/index.ts'),
    ],
    // One React, whether it comes from here or from the workspace.
    dedupe: ['react', 'react-dom'],
  },
  server: { port: 4190 },
});
