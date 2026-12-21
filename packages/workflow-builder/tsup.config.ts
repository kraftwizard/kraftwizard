import { defineConfig } from 'tsup';
import { baseConfig, clientBanner } from '../../tsup.base';

/** The build's date, compared with a licence key's `updatesUntil` (shared/license/verify.ts). */
const releaseDate = new Date(process.env.SOURCE_DATE_EPOCH ? Number(process.env.SOURCE_DATE_EPOCH) * 1000 : Date.now()).toISOString().slice(0, 10);

/** The language packs under ./locales (English and Spanish load with the editor). */
const LOCALES = ['fr', 'de', 'pt-BR', 'ar', 'he'];

const shared = {
  ...baseConfig,
  entry: {
    index: 'src/index.ts',
    ops: 'src/ops/index.ts',
    element: 'src/element/index.ts',
    ai: 'src/ai/index.ts',
    // Language packs (EMB-23): one file each, so a host loads only its own.
    ...Object.fromEntries(LOCALES.map((l) => [`locales/${l}`, `src/locales/${l}.ts`])),
  },
  // The commercial package doesn't ship its source in source maps.
  sourcemap: false,
  banner: clientBanner,
  define: { __KRAFTWIZARD_RELEASE_DATE__: JSON.stringify(releaseDate) },
};

// ESM splits, so panels and dialogs not needed on first paint load when first
// opened (React.lazy). Entries share chunks only for code they both use; a
// language pack imports nothing. CommonJS stays
// one file: its consumers get the dynamic imports inlined.
export default defineConfig([
  { ...shared, format: ['esm'], splitting: true },
  { ...shared, format: ['cjs'], splitting: false, clean: false },
]);
