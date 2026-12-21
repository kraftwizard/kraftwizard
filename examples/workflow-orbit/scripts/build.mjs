#!/usr/bin/env node
// Bundles the two processes, `server/host.ts` and `server/worker.ts`, into
// `.build/` for Node. The KraftWizard packages come from their sources in
// this repository, through tsconfig.json's `paths`; `pg` stays a normal
// import. In your app, install the packages and use tsc or your own bundler.
import { build } from 'esbuild';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Builds `entries` (names under server/) into `outdir`; returns their paths there. */
export async function buildOrbit(entries = ['host', 'worker'], outdir = join(root, '.build'), { sourcemap = 'inline' } = {}) {
  await build({
    absWorkingDir: root,
    entryPoints: Object.fromEntries(entries.map((e) => [e, join(root, 'server', `${e}.ts`)])),
    outdir,
    outExtension: { '.js': '.mjs' },
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    tsconfig: join(root, 'tsconfig.json'),
    // Everything is bundled but pg, which loads from node_modules as usual.
    packages: 'bundle',
    external: ['pg', 'pg-native'],
    alias: { '@kraftwizard/expressions': resolve(root, '../../packages/expressions/src/index.ts') },
    sourcemap,
    logLevel: 'warning',
  });
  return Object.fromEntries(entries.map((e) => [e, join(outdir, `${e}.mjs`)]));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const out = await buildOrbit();
  console.log(`Built ${Object.values(out).join(', ')}`);
}
