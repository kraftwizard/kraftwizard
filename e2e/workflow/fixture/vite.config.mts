// The workflow specs' fixture page, built from the packages' sources like
// examples/workflow-vite. Its styles come from workflow-builder/dist/styles.css,
// which `node packages/workflow-builder/scripts/build-css.mjs` writes from the
// sources and @kraftwizard/forms-components' built stylesheet; the specs' server
// command (e2e/workflow/playwright.config.ts) builds both first.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const packages = resolve(import.meta.dirname, '../../../packages');
const source = (name: string, path: string) => ({ find: new RegExp(`^${name.replace(/[/.]/g, '\\$&')}$`), replacement: resolve(packages, path) });

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  resolve: {
    alias: [
      source('@kraftwizard/workflow-builder/styles.css', 'workflow-builder/dist/styles.css'),
      source('@kraftwizard/workflow-builder', 'workflow-builder/src/index.ts'),
      source('@kraftwizard/workflow-core', 'workflow-core/src/index.ts'),
      // The entries the editor imports too, so a dry run uses the runtime's sources, not a stale build.
      source('@kraftwizard/workflow-core/runtime', 'workflow-core/src/runtime-entry/index.ts'),
      source('@kraftwizard/workflow-core/ops', 'workflow-core/src/ops/index.ts'),
      source('@kraftwizard/forms-core', 'core/src/index.ts'),
      source('@kraftwizard/forms-components', 'components/src/index.ts'),
      source('@kraftwizard/expressions', 'expressions/src/index.ts'),
    ],
    dedupe: ['react', 'react-dom'],
  },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 5000 },
  preview: { port: 4191, strictPort: true },
  logLevel: 'warn',
});
