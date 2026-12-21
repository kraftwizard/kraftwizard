#!/usr/bin/env node
/**
 * Verify every published package produces a usable tarball.
 *
 * This is the check that would have caught the state this repo shipped in
 * before: `npm pack --dry-run` on `@kraftwizard/forms-core` produced a **605-byte**
 * tarball containing nothing but `package.json`, because `dist/` had never been
 * built. `@kraftwizard/forms-themes` was worse — it shipped `dist/` while every
 * `exports` key pointed at `./src/*.css`, so not one export path resolved
 * inside the published artifact.
 *
 * Neither failure is visible from the repo. Both are obvious here.
 *
 * Checks, per package:
 *   1. `npm pack --dry-run --json` lists the files that would ship.
 *   2. Every path referenced anywhere in `exports` (plus `main`, `module`,
 *      `types`) is present in that list.
 *   3. No dependency uses a `file:` or `workspace:` specifier — those publish
 *      literally and yield an uninstallable package.
 *   4. `publishConfig.access` is `public` — the first publish of a scoped
 *      package fails without it.
 *   5. README and LICENSE are present; npm renders a blank page otherwise.
 *      SECURITY.md ships with every package.
 *   6. The tarball is not suspiciously tiny.
 *   7. Every package ships `dist/sbom.cdx.json`, about itself, listing each
 *      of its production dependencies.
 *   8. Every relative link in a shipped Markdown page reaches a file that
 *      ships, in this package or in a sibling `@kraftwizard` one as an install
 *      lays them out (`node_modules/@kraftwizard/<name>/`), not a repo path.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const PACKAGES = [
  'core',
  'components',
  'builder',
  'themes',
  'expressions',
  'sanitize-dompurify',
  'workflow-core',
  'workflow-builder',
];

/** Smallest believable tarball. Anything under this means `dist/` is missing. */
const MIN_UNPACKED_BYTES = 4096;

const problems = [];
/** What each package ships, by its name in an install's `node_modules/@kraftwizard/`. */
const shippedBy = new Map();
/** Each package's shipped Markdown, for the link check once every package is packed. */
const pages = [];
const note = (pkg, message) => problems.push(`${pkg}: ${message}`);

/**
 * Refuse to publish the builder with a licence key that is not the vendor's.
 *
 * Two ways this goes wrong, both silent and both unrecoverable after publish:
 * the placeholder (which verifies nothing, so every paying customer sees a
 * watermark), or the throwaway development key (whose private half is not
 * secret, so anyone holding it can mint free licences forever).
 *
 * Fingerprints rather than the keys themselves, so this file stays readable
 * and adding a new bad key is one line.
 */
const FORBIDDEN_PUBLIC_KEYS = {
  // Ships in the repo as a placeholder.
  PLACEHOLDER: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEPLACEHOLDER',
  // sha256(publicKey)[0..16] of the development key generated during setup.
  'a9291728633e71ac': 'development key — its private half is not secret',
};

function checkLicenseKey() {
  // Shared by both commercial builders, which bundle it.
  const source = join(root, 'shared', 'license', 'verify.ts');
  if (!existsSync(source)) return;

  // Every key in the trusted ring, by its id.
  const ring = readFileSync(source, 'utf8').match(/const PUBLIC_KEYS[^=]*=\s*\{([\s\S]*?)\};/);
  const entries = ring ? [...ring[1].matchAll(/'([^']+)':\s*'([^']+)'/g)] : [];
  if (entries.length === 0) {
    note('@kraftwizard/forms-builder', 'could not find any key in PUBLIC_KEYS — licence gate may be gone');
    return;
  }

  for (const [, kid, key] of entries) {
    if (key.startsWith(FORBIDDEN_PUBLIC_KEYS.PLACEHOLDER)) {
      note('@kraftwizard/forms-builder', 'licence public key is still the PLACEHOLDER — no key will ever verify');
      continue;
    }

    const fingerprint = createHash('sha256').update(key).digest('hex').slice(0, 16);
    // Keys name their signer by this id; a mismatch would reject every
    // licence the key signed.
    if (kid !== fingerprint) {
      note('@kraftwizard/forms-builder', `licence key id ${kid} does not match its key (fingerprint ${fingerprint})`);
    }
    const reason = FORBIDDEN_PUBLIC_KEYS[fingerprint];
    if (reason) {
      note(
        '@kraftwizard/forms-builder',
        `licence public key is the ${reason}. Run \`node scripts/sign-license.mjs keygen\`, ` +
          'add the new public key to PUBLIC_KEYS in shared/license/verify.ts, and store the ' +
          'private half in a secret manager'
      );
    }
  }
}

/** Every string that looks like a file path inside an exports subtree. */
function collectPaths(node, found = new Set()) {
  if (typeof node === 'string') {
    if (node.startsWith('./')) found.add(node.slice(2));
    return found;
  }
  if (node && typeof node === 'object') {
    for (const value of Object.values(node)) collectPaths(value, found);
  }
  return found;
}

checkLicenseKey();

for (const name of PACKAGES) {
  const dir = join(root, 'packages', name);
  const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const id = manifest.name;

  // ---- 1. what would actually ship -------------------------------------
  let packed;
  try {
    const raw = execFileSync('npm', ['pack', '--dry-run', '--json'], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    packed = JSON.parse(raw)[0];
  } catch (error) {
    note(id, `npm pack failed — ${error.message.split('\n')[0]}`);
    continue;
  }

  const shipped = new Set(packed.files.map((f) => f.path));
  shippedBy.set(id.replace(/^@kraftwizard\//, ''), shipped);
  for (const f of shipped) if (f.endsWith('.md')) pages.push({ id, dir, file: f });

  // ---- 2. every declared entry point resolves ---------------------------
  const declared = collectPaths(manifest.exports);
  for (const extra of [manifest.main, manifest.module, manifest.types]) {
    if (typeof extra === 'string' && extra.startsWith('./')) declared.add(extra.slice(2));
  }

  for (const path of declared) {
    // A wildcard key like "./*.css" cannot be checked literally; verify the
    // directory it points into shipped something instead.
    if (path.includes('*')) {
      const prefix = path.split('*')[0];
      if (![...shipped].some((f) => f.startsWith(prefix))) {
        note(id, `exports pattern "./${path}" matches nothing in the tarball`);
      }
      continue;
    }
    if (!shipped.has(path)) {
      note(id, `exports names "./${path}" but the tarball has no such file`);
    }
  }

  // ---- 3. no unpublishable dependency specifiers ------------------------
  for (const [dep, range] of Object.entries(manifest.dependencies ?? {})) {
    if (/^(file:|workspace:|link:)/.test(range)) {
      note(id, `dependency ${dep} uses "${range}" — publishes literally and cannot install`);
    }
  }

  // ---- 4. scoped packages need explicit public access -------------------
  if (id.startsWith('@') && manifest.publishConfig?.access !== 'public') {
    note(id, 'publishConfig.access must be "public" or the first publish is rejected');
  }

  // ---- 5. npm page would render blank -----------------------------------
  for (const doc of ['README.md']) {
    if (!existsSync(join(dir, doc))) note(id, `${doc} is missing`);
  }
  // Where to report a vulnerability, and how fast we answer, travels with the package (DOC-11).
  if (!shipped.has('SECURITY.md')) note(id, 'no SECURITY.md in the tarball — add it to `files`');
  const hasLicense = ['LICENSE', 'LICENSE.md', 'LICENSE.txt'].some((f) =>
    existsSync(join(dir, f))
  );
  if (!hasLicense) note(id, 'no LICENSE file');

  // ---- 6. the commercial package does not ship its source ----------------
  // A source map with `sourcesContent` is the complete, commented source:
  // the builder's tarball once carried all of it, the licence check
  // included, in 850 kB of maps.
  if (manifest.license !== 'MIT') {
    const maps = [...shipped].filter((f) => f.endsWith('.map'));
    if (maps.length) {
      note(id, `ships ${maps.length} source map(s) (${maps.slice(0, 3).join(', ')}…) — they contain its source`);
    }
  }

  // ---- 7. every package ships its SBOM, of itself and what it installs ----
  if (!shipped.has('dist/sbom.cdx.json')) {
    note(id, 'no dist/sbom.cdx.json in the tarball — the build writes it with scripts/sbom.mjs');
  } else {
    const bom = JSON.parse(readFileSync(join(dir, 'dist', 'sbom.cdx.json'), 'utf8'));
    const listed = new Set((bom.components ?? []).map((c) => c.name));
    const missing = Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies }).filter((d) => !listed.has(d));
    if (bom.bomFormat !== 'CycloneDX' || bom.metadata?.component?.name !== id || bom.metadata.component.version !== manifest.version) {
      note(id, `dist/sbom.cdx.json describes ${bom.metadata?.component?.name}@${bom.metadata?.component?.version}, not this package: rebuild it`);
    } else if (missing.length) {
      note(id, `dist/sbom.cdx.json leaves out its dependencies ${missing.join(', ')}: rebuild it`);
    }
  }
  // ---- and their AI-readable docs (AI-02) ----------------------------------
  for (const file of ['dist/llms.txt', 'dist/llms-full.txt']) {
    if (id.startsWith('@kraftwizard/workflow-') && !shipped.has(file)) note(id, `no ${file} in the tarball — the build writes it with scripts/llms.mjs`);
  }

  // ---- 8. sanity on size -------------------------------------------------
  if (packed.unpackedSize < MIN_UNPACKED_BYTES) {
    note(id, `unpacked size is only ${packed.unpackedSize} B — dist/ is probably missing`);
  }

  const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
  console.log(
    `${problems.length ? ' ' : ''}${id.padEnd(30)} ${String(packed.entryCount).padStart(3)} files  ` +
      `${kb(packed.size).padStart(9)} packed  ${kb(packed.unpackedSize).padStart(10)} unpacked`
  );
}

// ---- 9. links in shipped docs reach shipped files -------------------------
// A page's relative link is resolved as if under node_modules/@kraftwizard/<name>/: a link out of the
// package must name a sibling package by its published name and a file that package ships.
const linkProblems = new Map();
for (const { id, dir, file } of pages) {
  const name = id.replace(/^@kraftwizard\//, '');
  const text = readFileSync(join(dir, file), 'utf8').replace(/```[\s\S]*?```/g, '');
  for (const m of text.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)) {
    const link = decodeURI(m[1]);
    if (/^[a-z][a-z0-9+.-]*:/i.test(link)) continue;
    const parts = posix.normalize(posix.join(name, posix.dirname(file), link)).split('/');
    const target = shippedBy.get(parts[0]);
    const rest = parts.slice(1).join('/').replace(/\/$/, '');
    const ok = parts[0] !== '..' && target && (rest === '' || target.has(rest) || [...target].some((f) => f.startsWith(`${rest}/`)));
    if (!ok) {
      if (!linkProblems.has(id)) linkProblems.set(id, []);
      linkProblems.get(id).push(`${file} → ${link}`);
    }
  }
}
for (const [id, links] of linkProblems) note(id, `${links.length} link(s) in shipped docs reach nothing an install has: ${links.slice(0, 6).join(', ')}${links.length > 6 ? '…' : ''}`);

if (problems.length) {
  console.error(`\n${problems.length} packaging problem(s):\n`);
  for (const p of problems) console.error(`  ✗ ${p}`);
  process.exit(1);
}

console.log('\nAll packages pack cleanly.');
