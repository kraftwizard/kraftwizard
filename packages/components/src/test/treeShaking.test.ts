// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { rollup } from 'rollup';
import { build } from 'esbuild';

/**
 * What one import from the built package costs (ARCH-01).
 *
 * The package is one module whose top level held impure calls —
 * `forwardRef(...)` for every component, `baseDescriptors.map(...)`,
 * `Object.freeze(...)`, a property table full of spreads — each referencing
 * the components. A bundler must keep an impure call, so `sideEffects` could
 * not help: importing the three-line `cn` helper kept all 64 components
 * (~114 KB gzipped measured with esbuild). These bundle the built
 * `dist/index.js` with Rollup (Vite's production build) and with esbuild,
 * keeping every dependency external, and budget how much of this package's
 * own code each import keeps.
 */

const DIST = join(__dirname, '..', '..', 'dist', 'index.js');

type Bundler = (importLine: string) => Promise<number>;

/** Bytes of dist/index.js that Rollup keeps for `importLine`. */
const withRollup: Bundler = async (importLine) => {
  const bundle = await rollup({
    input: 'entry',
    external: (id) => id !== 'entry' && id !== 'components' && !id.startsWith('/') && !id.startsWith('.'),
    plugins: [
      {
        name: 'entry',
        resolveId: (id) => (id === 'entry' ? id : id === 'components' ? DIST : null),
        load: (id) => (id === 'entry' ? importLine : null),
      },
    ],
    onwarn: () => {},
  });
  const { output } = await bundle.generate({ format: 'esm' });
  return output[0].modules[DIST]?.renderedLength ?? 0;
};

/** Bytes of dist/index.js that esbuild keeps for `importLine`. */
const withEsbuild: Bundler = async (importLine) => {
  const result = await build({
    stdin: { contents: importLine, resolveDir: process.cwd(), loader: 'js' },
    bundle: true,
    format: 'esm',
    write: false,
    metafile: true,
    outfile: 'out.js',
    logLevel: 'silent',
    plugins: [
      {
        name: 'entry',
        setup(b) {
          b.onResolve({ filter: /^components$/ }, () => ({ path: DIST }));
          // Dependencies become empty stubs without side effects rather than
          // externals, whose import statements esbuild would count as
          // this package's code.
          b.onResolve({ filter: /^[^./]/ }, (args) => ({ path: args.path, namespace: 'stub', sideEffects: false }));
          b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
        },
      },
    ],
  });
  const [output] = Object.values(result.metafile.outputs);
  return output.inputs[relative(process.cwd(), DIST)]?.bytesInOutput ?? 0;
};

beforeAll(() => {
  if (!existsSync(DIST)) {
    throw new Error('dist/index.js is missing — run `npm run build -w @kraftwizard/forms-components` first.');
  }
});

describe.each([
  ['Rollup', withRollup],
  ['esbuild', withEsbuild],
])('importing one export with %s keeps only what it uses', (_name, ownCodeFor) => {
  let everything = 0;
  beforeAll(async () => {
    everything = await ownCodeFor("import { registerAllComponents } from 'components'; registerAllComponents();");
  });

  it('registerAllComponents still brings every component', () => {
    expect(everything).toBeGreaterThan(150 * 1024);
  });

  it('cn keeps a few hundred bytes, not the whole package', async () => {
    expect(await ownCodeFor("import { cn } from 'components'; console.log(cn('a'));")).toBeLessThan(1024);
  });

  it('one field component keeps a small fraction of the package', async () => {
    const kept = await ownCodeFor("import { TextField } from 'components'; console.log(TextField);");
    expect(kept).toBeLessThan(everything / 20);
  });
});
