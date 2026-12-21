import type { Options } from 'tsup';

/**
 * Shared build settings for every published package.
 *
 * Replaces Vite library mode, which had two problems that only show up after
 * publishing: its `external` arrays listed React but none of the 12 Radix
 * packages, zustand, dnd-kit or jspdf — so those were *bundled*, giving a
 * consumer two copies of every Radix context and two zustand stores — and
 * `vite-plugin-dts` cannot emit the `.d.cts` that a `require` consumer needs.
 * tsup externalises everything in `dependencies`/`peerDependencies`
 * automatically and emits both declaration formats.
 */
export const baseConfig: Options = {
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,

  // Off by default, opted into per package.
  //
  // Splitting is required for a dynamic `import()` to survive as one — with it
  // off, esbuild hoists `await import('./utils/pdfExport')` into a static
  // top-level import, so the builder's lazy jsPDF load silently became eager.
  //
  // But it is actively harmful for a package whose entry points must stay
  // isolated. Enabling it on `@kraftwizard/forms-components` let esbuild merge the
  // shared `cn` helper and `GoogleMapField` into one chunk that *both* entries
  // import — so the main entry pulled in `@react-google-maps/api` after all,
  // and a consumer without that optional peer failed to build. That is the
  // precise failure the subpath exists to prevent, and only the tarball smoke
  // test caught it.
  splitting: false,

  // Deliberately OFF. tsup implements `treeshake` with a rollup pass, and
  // rollup strips module-level directives — so enabling it silently deletes
  // the `"use client"` banner below, which a Next.js App Router consumer needs
  // to import anything here at all. It saved 2.4 KB on core; consumers
  // tree-shake through ESM + `sideEffects` regardless.
  treeshake: false,

  // Deliberately unminified. Consumers minify; a pre-minified library defeats
  // their tree-shaking and turns every stack trace into `t.n is not a
  // function`. This is what Radix, TanStack and Zustand ship, and it means the
  // `terser` dependency the Vite configs required is never needed.
  minify: false,

  target: 'es2020',

  outExtension({ format }) {
    return { js: format === 'cjs' ? '.cjs' : '.js' };
  },
};

/**
 * Every component in this repo is client-side — hooks, context, event
 * handlers. Without the directive, importing any of them from a Next.js App
 * Router server component is a hard build error, and the demo needs
 * `next/dynamic({ ssr: false })` to work around it.
 *
 * The banner goes on JS output only; a `.d.ts` with a stray directive is noise.
 */
export const clientBanner = { js: '"use client";' };
