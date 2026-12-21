#!/usr/bin/env node
/**
 * Type-check every forms package's built declarations as a strict consumer
 * would: in a scratch project that imports each entry point, with
 * `skipLibCheck: false`.
 *
 * Our own `tsc` runs skip library checks, so nothing read the `.d.ts` files
 * we publish the way a project that checks its libraries does. Those files
 * pulled in `jsep`'s own typings, which do not compile under such a project
 * (TS1203), and every consumer with `skipLibCheck: false` got errors from our
 * package. This compiles the published types — and the dependency typings
 * they reach — in both module resolutions a consumer is likely to use.
 *
 *   node scripts/types-check.mjs     after `npm run build`
 */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The forms packages, by folder. */
const PACKAGES = ['core', 'components', 'builder', 'themes', 'expressions', 'sanitize-dompurify'];

/** Each package's entry points that have types, as an importer names them. */
function specifiers(dir) {
  const manifest = JSON.parse(readFileSync(join(root, 'packages', dir, 'package.json'), 'utf8'));
  return Object.entries(manifest.exports ?? {})
    .filter(([, target]) => typeof target === 'object' && (target.import?.types || target.types))
    .map(([subpath]) => (subpath === '.' ? manifest.name : `${manifest.name}${subpath.slice(1)}`));
}

/**
 * Inside the repo's node_modules, so the packages and their dependencies
 * resolve as installed — the workspace links point at the built packages.
 */
const scratch = join(root, 'node_modules', '.cache', 'types-check');
rmSync(scratch, { recursive: true, force: true });
mkdirSync(scratch, { recursive: true });

/** How a consumer resolves us, and the extension that makes the file ESM or CommonJS. */
const MODES = {
  bundler: { ext: 'mts', module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler },
  'node16 ESM': { ext: 'mts', module: ts.ModuleKind.Node16, moduleResolution: ts.ModuleResolutionKind.Node16 },
  // A `.cts` file resolves the `require` condition: the `.d.cts` files.
  'node16 CommonJS': { ext: 'cts', module: ts.ModuleKind.Node16, moduleResolution: ts.ModuleResolutionKind.Node16 },
};

let failed = false;
for (const dir of PACKAGES) {
  const imports = specifiers(dir);
  // Every export read, so each declaration is resolved and checked.
  const source = imports.map((name, i) => `import * as e${i} from '${name}';\nexport type T${i} = typeof e${i};`).join('\n');
  for (const [mode, { ext, ...options }] of Object.entries(MODES)) {
    const file = join(scratch, `${dir}.${mode.replace(/\W+/g, '-')}.${ext}`);
    writeFileSync(file, `${source}\n`);
    const program = ts.createProgram([file], {
      ...options,
      target: ts.ScriptTarget.ES2022,
      strict: true,
      skipLibCheck: false,
      noEmit: true,
      jsx: ts.JsxEmit.ReactJSX,
      lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
      // Only the typings these imports reach, not every @types package installed.
      types: [],
    });
    const errors = ts.getPreEmitDiagnostics(program);
    const label = `${imports.join(', ')} (${mode})`;
    if (errors.length === 0) {
      console.log(`✓ ${label}`);
      continue;
    }
    failed = true;
    console.log(`✗ ${label}`);
    for (const diagnostic of errors.slice(0, 10)) {
      const where = diagnostic.file
        ? `${diagnostic.file.fileName.replace(`${root}/`, '')}:${diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line + 1}`
        : '';
      console.log(`    TS${diagnostic.code} ${where} ${ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')}`);
    }
    if (errors.length > 10) console.log(`    … and ${errors.length - 10} more`);
  }
}

rmSync(scratch, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
