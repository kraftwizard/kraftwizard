import { defineConfig } from 'tsup';
import { baseConfig, clientBanner } from '../../tsup.base';

export default defineConfig([
  {
    ...baseConfig,
    entry: {
      index: 'src/index.ts',
      // Its own entry so `@react-google-maps/api` — an optional peer — never
      // enters the main graph. See src/google-map.ts.
      'google-map': 'src/google-map.ts',
    },
    banner: clientBanner,
    // The two builds run at once; one cleaning removed the other's output.
    // `npm run build` empties dist first instead.
    clean: false,
  },
  // Built apart, without the "use client" banner: a directive applies to a
  // whole file, and a server can't call a client module (see src/catalogue.ts).
  { ...baseConfig, entry: { catalogue: 'src/catalogue.ts' }, clean: false },
]);
