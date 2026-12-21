import { readFileSync } from 'node:fs';
import { defineConfig } from 'tsup';
import { baseConfig, clientBanner } from '../../tsup.base';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

// Lets a copy of core tell another copy's version apart (see src/utils/singleton.ts).
const define = { __KRAFTWIZARD_CORE_VERSION__: JSON.stringify(version) };

export default defineConfig([
  {
    ...baseConfig,
    entry: { index: 'src/index.ts' },
    banner: clientBanner,
    // Spanish and French, fetched on first use from the package's own entry
    // (src/engine/i18nEngine.ts): a dynamic import a bundler splits off.
    external: ['@kraftwizard/forms-core/locales'],
    define,
    // The two builds run at once; one cleaning removed the other's output.
    // `npm run build` empties dist first instead.
    clean: false,
  },
  // The server entries are built apart, without the "use client" banner: a
  // directive applies to a whole file, and Next.js treats every export of a
  // client module as uncallable on the server (see src/server.ts).
  {
    ...baseConfig,
    entry: { server: 'src/server.ts', 'server/validate': 'src/server/validate.ts', locales: 'src/locales/index.ts' },
    clean: false,
    // As in the main entry: left as an import, which a server never runs
    // (./server/validate registers the locales itself), not inlined.
    external: ['@kraftwizard/forms-core/locales'],
    define,
  },
]);
