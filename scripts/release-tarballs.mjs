#!/usr/bin/env node
/**
 * Publish exactly what was verified. The release job used to build again
 * while holding the npm token and the OIDC token, so what reached npm was a
 * build no check had seen, made with credentials in reach of every build
 * tool. Now a job with no credentials builds once, packs every published
 * package, runs the checks and keeps the tarballs; the publishing job builds
 * nothing and publishes those files, checked against their recorded hashes.
 * Packages named in release-hold.json are left out of all three steps.
 *
 *   node scripts/release-tarballs.mjs pack <dir>      pack every published package into <dir>, with manifest.json
 *   node scripts/release-tarballs.mjs verify <dir>    pack again and fail unless every tarball is byte-for-byte the same
 *   node scripts/release-tarballs.mjs publish <dir>   check each tarball's hash, then `npm publish` it, dependencies first,
 *                                                     skipping versions already on npm; tags each `name@version` and prints
 *                                                     "New tag:" lines, which changesets/action turns into releases
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [mode, dirArg] = process.argv.slice(2);
if (!['pack', 'verify', 'publish'].includes(mode) || !dirArg) {
  console.error('Usage: release-tarballs.mjs pack|verify|publish <dir>');
  process.exit(2);
}
const dir = resolve(dirArg);

const sha512 = (file) => createHash('sha512').update(readFileSync(file)).digest('hex');

/**
 * The packages held back from releases (release-hold.json): checked like the
 * rest, but never packed or published. A name that isn't a published package
 * here is a mistake, and stops the release rather than holding nothing.
 */
function held(published) {
  const file = join(root, 'release-hold.json');
  const hold = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).hold ?? [] : [];
  const unknown = hold.filter((n) => !published.some((p) => p.json.name === n));
  if (unknown.length) throw new Error(`release-hold.json holds ${unknown.join(', ')}, which isn't a published package here`);
  return new Set(hold);
}

/** The published packages, each after the ones it depends on, without the held ones. */
function packages() {
  const published = readdirSync(join(root, 'packages'))
    .map((d) => join(root, 'packages', d))
    .filter((d) => existsSync(join(d, 'package.json')))
    .map((d) => ({ dir: d, json: JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')) }))
    .filter((p) => !p.json.private);
  const hold = held(published);
  const all = published.filter((p) => !hold.has(p.json.name));
  // A released package can't need a held one: it would install from nowhere.
  for (const p of all) {
    const needs = Object.keys({ ...p.json.dependencies, ...p.json.peerDependencies }).filter((n) => hold.has(n));
    if (needs.length) throw new Error(`${p.json.name} depends on ${needs.join(', ')}, held back in release-hold.json`);
  }
  const names = new Set(all.map((p) => p.json.name));
  const ordered = [];
  const visit = (p, seen = new Set()) => {
    if (ordered.includes(p) || seen.has(p)) return;
    seen.add(p);
    const deps = Object.keys({ ...p.json.dependencies, ...p.json.peerDependencies }).filter((n) => names.has(n));
    for (const n of deps) visit(all.find((x) => x.json.name === n), seen);
    ordered.push(p);
  };
  for (const p of all.sort((a, b) => a.json.name.localeCompare(b.json.name))) visit(p);
  return ordered;
}

/** Packs each published package into `into`; returns the manifest. */
function packAll(into) {
  mkdirSync(into, { recursive: true });
  return packages().map(({ dir: pkgDir, json }) => {
    if (!existsSync(join(pkgDir, 'dist'))) throw new Error(`${json.name} isn't built: run npm run build first`);
    const out = execFileSync('npm', ['pack', '--json', '--pack-destination', into], { cwd: pkgDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const file = JSON.parse(out.slice(out.indexOf('[')))[0].filename;
    return { name: json.name, version: json.version, file, sha512: sha512(join(into, file)) };
  });
}

const manifestFile = join(dir, 'manifest.json');

if (mode === 'pack') {
  rmSync(dir, { recursive: true, force: true });
  const manifest = packAll(dir);
  writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  for (const t of manifest) console.log(`${t.file}  ${t.sha512.slice(0, 16)}…`);
} else if (mode === 'verify') {
  // After the checks: the same build packs to the same bytes, so nothing they ran changed what ships.
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const again = mkdtempSync(join(tmpdir(), 'kw-tarballs-'));
  try {
    const fresh = new Map(packAll(again).map((t) => [t.name, t]));
    const differ = manifest.filter((t) => fresh.get(t.name)?.sha512 !== t.sha512 || sha512(join(dir, t.file)) !== t.sha512);
    if (differ.length || fresh.size !== manifest.length) {
      console.error(`Packing again gave different tarballs: ${differ.map((t) => t.name).join(', ') || 'a different set of packages'}`);
      process.exit(1);
    }
    console.log(`${manifest.length} tarballs verified: packing again gives the same bytes.`);
  } finally {
    rmSync(again, { recursive: true, force: true });
  }
} else {
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  for (const t of manifest) {
    if (sha512(join(dir, t.file)) !== t.sha512) throw new Error(`${t.file} isn't the tarball that was verified: its hash differs from manifest.json`);
  }
  for (const t of manifest) {
    let published = false;
    try {
      published = execFileSync('npm', ['view', `${t.name}@${t.version}`, 'version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() === t.version;
    } catch {
      // Not on npm yet.
    }
    if (published) {
      console.log(`${t.name}@${t.version} is already on npm`);
      continue;
    }
    // The tarball's own package.json carries publishConfig: public access and provenance.
    execFileSync('npm', ['publish', join(dir, t.file)], { cwd: root, stdio: 'inherit' });
    execFileSync('git', ['tag', `${t.name}@${t.version}`], { cwd: root, stdio: 'inherit' });
    console.log(`New tag: ${t.name}@${t.version}`);
  }
}
