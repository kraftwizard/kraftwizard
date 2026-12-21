import { defineConfig } from 'tsup';
import { baseConfig, clientBanner } from '../../tsup.base';

/**
 * The day this build was made, which the licence check compares with a key's
 * `updatesUntil` (see src/license/verify.ts). `SOURCE_DATE_EPOCH` pins it for
 * a reproducible release build.
 */
const releaseDate = new Date(
  process.env.SOURCE_DATE_EPOCH ? Number(process.env.SOURCE_DATE_EPOCH) * 1000 : Date.now()
)
  .toISOString()
  .slice(0, 10);

/** The language packs under ./locales. */
const LOCALES = ['es'];

export default defineConfig([{
  ...baseConfig,
  // The two builds run at once; one cleaning removed the other's output.
  // `npm run build:js` empties dist first instead.
  clean: false,
  entry: {
    index: 'src/index.ts',
    // Keeps jsPDF (~350 kB) out of the main chunk. See src/pdf-export.ts.
    'pdf-export': 'src/pdf-export.ts',
    // Language packs (F-10): one file each, which the designer loads the
    // first time it runs in that language, or a host imports and passes as
    // `messages`. English comes with the designer.
    ...Object.fromEntries(LOCALES.map((l) => [`locales/${l}`, `src/locales/${l}.ts`])),
  },

  // The one package that needs it: the toolbar's `await import('./utils/
  // pdfExport')` is hoisted into a static import without it, which makes the
  // lazy load eager. Safe here because both entry points already depend on
  // jsPDF deliberately — unlike components, where splitting leaked an optional
  // peer into the main entry.
  splitting: true,

  // No source maps for the commercial package. With `sourcesContent` a map is
  // the complete, commented source — the tarball shipped all 22 files of the
  // product it sells, licence check included, in 850 kB of maps (58% of the
  // tarball). The MIT packages keep theirs.
  sourcemap: false,

  banner: clientBanner,

  define: { __KRAFTWIZARD_RELEASE_DATE__: JSON.stringify(releaseDate) },
},
// Licence checks for server code, built apart and without the "use client"
// banner (see src/server.ts).
{
  ...baseConfig,
  entry: { server: 'src/server.ts' },
  clean: false,
  sourcemap: false,
  define: { __KRAFTWIZARD_RELEASE_DATE__: JSON.stringify(releaseDate) },
}]);
