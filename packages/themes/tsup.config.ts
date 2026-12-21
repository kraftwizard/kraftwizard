import { defineConfig } from 'tsup';
import { baseConfig } from '../../tsup.base';

// The CSS is built separately by scripts/build.js (postcss + cssnano). This
// only compiles the theme-name map, which needs a CJS build too — without one
// a `require()` consumer could reach it via dynamic import only.
export default defineConfig({
  ...baseConfig,
  entry: { index: 'src/index.ts' },
  clean: false, // scripts/build.js has already written the CSS into dist/
});
