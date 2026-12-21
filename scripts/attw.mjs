#!/usr/bin/env node
/**
 * Run @arethetypeswrong/cli against every published package.
 *
 * Catches the dual-package problems that `tsc --noEmit` cannot see, because
 * they only exist in the *published* shape: a `require` consumer resolving
 * ESM-only types, a missing `.d.cts`, an `exports` map that resolves JS but not
 * types, or a package claiming CJS while shipping ESM.
 *
 * Ten seconds, and it is the difference between "works in our monorepo" and
 * "works in someone else's build".
 */

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const attwBin = join(root, 'node_modules', '.bin', 'attw');

/** The package's own name, from its manifest. */
const packageName = (dir) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name;

/**
 * Entry points worth type-checking, per package.
 *
 * Given explicitly rather than auto-discovered so that `./styles.css` is
 * excluded — attw tries to resolve *types* for it and reports "Resolution
 * failed" in all four modes, which is true and meaningless: a stylesheet has
 * no types. Auto-discovery therefore reports two component packages as broken
 * forever, and a check that is always red gets ignored.
 */
const PACKAGES = {
  core: ['.', './server', './server/validate', './locales'],
  components: ['.', './google-map', './catalogue'],
  builder: ['.', './pdf-export', './server', './locales/es'],
  themes: ['.'],
  expressions: ['.', './checks'],
  'sanitize-dompurify': ['.'],
  'workflow-core': ['.', './runtime', './git', './ops', './mcp', './partners', './sandbox', './steps', './postgres', './webhooks', './testing'],
  'workflow-builder': ['.', './ops', './element', './ai', './locales/fr', './locales/de', './locales/pt-BR', './locales/ar', './locales/he'],
};

/**
 * `node16` rather than the default `strict`.
 *
 * `strict` includes the node10 resolution algorithm, which predates the
 * `exports` field entirely and therefore cannot resolve *any* subpath. React 18
 * and 19 both require far newer toolchains than that, so a node10 failure
 * describes a consumer who could not run this library regardless.
 */
const PROFILE = 'node16';

let failed = 0;

for (const [name, entrypoints] of Object.entries(PACKAGES)) {
  const dir = join(root, 'packages', name);
  let tarball;

  try {
    execFileSync('npm', ['pack', '--silent'], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] });
    tarball = readdirSync(dir).find((f) => f.endsWith('.tgz'));

    // The locally installed binary, not `npx --yes` — that resolves whatever
    // the registry currently serves, so the check silently changes version
    // under you and a lockfile pin means nothing.
    const out = execFileSync(
      attwBin,
      [
        tarball,
        '--profile',
        PROFILE,
        '--entrypoints',
        ...entrypoints,
        '--format',
        'table-flipped',
        '--no-summary',
      ],
      { cwd: dir, encoding: 'utf8' }
    );

    console.log(`\n── ${packageName(dir)} ─────────────────────────────`);
    console.log(out.trim());
  } catch (error) {
    failed++;
    console.error(`\n── ${packageName(dir)} — FAILED ───────────────────`);
    console.error((error.stdout ?? '') + (error.stderr ?? ''));
  } finally {
    if (tarball) unlinkSync(join(dir, tarball));
  }
}

if (failed) {
  console.error(`\n${failed} package(s) have type-resolution problems.`);
  process.exit(1);
}

console.log('\nType resolution is correct for every package.');
