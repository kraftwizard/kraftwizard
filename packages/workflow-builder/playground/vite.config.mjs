// A local page for trying the editor against its sources: `npm run playground`.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const pkgs = resolve(import.meta.dirname, '../..');
// workflow-core's subpaths, as its tsup.config.ts maps them to sources.
const coreEntries = { runtime: 'runtime-entry', git: 'git', ops: 'ops', mcp: 'mcp', partners: 'partners', sandbox: 'sandbox', steps: 'steps-external', postgres: 'postgres', webhooks: 'webhooks', testing: 'testing' };
// Exact matches only: a plain string alias is a prefix, so '@kraftwizard/workflow-core'
// would turn '@kraftwizard/workflow-core/runtime' into '…/src/index.ts/runtime'.
const exact = (name, path) => ({ find: new RegExp(`^${name.replace(/[/.]/g, '\\$&')}$`), replacement: path });
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  define: { __KRAFTWIZARD_RELEASE_DATE__: 'undefined' },
  resolve: {
    alias: [
      exact('@kraftwizard/forms-core', resolve(pkgs, 'core/src/index.ts')),
      exact('@kraftwizard/forms-components', resolve(pkgs, 'components/src/index.ts')),
      exact('@kraftwizard/expressions', resolve(pkgs, 'expressions/src/index.ts')),
      exact('@kraftwizard/workflow-core/schema.json', resolve(pkgs, 'workflow-core/schema.json')),
      ...Object.entries(coreEntries).map(([sub, dir]) => exact(`@kraftwizard/workflow-core/${sub}`, resolve(pkgs, `workflow-core/src/${dir}/index.ts`))),
      exact('@kraftwizard/workflow-core', resolve(pkgs, 'workflow-core/src/index.ts')),
      exact('@kraftwizard/workflow-builder/styles.css', resolve(import.meta.dirname, 'styles.css')),
      exact('@kraftwizard/workflow-builder', resolve(pkgs, 'workflow-builder/src/index.ts')),
    ],
  },
  server: { port: 4180, strictPort: false },
});
