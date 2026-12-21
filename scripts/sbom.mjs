#!/usr/bin/env node
/**
 * The software bill of materials for a package (TRU-06): CycloneDX 1.5,
 * production dependencies only, with the package itself as the subject.
 * Written to `dist/sbom.cdx.json` as part of the build, so every published
 * tarball carries the SBOM of exactly what it was built with.
 *
 *   node scripts/sbom.mjs <package folder>     e.g. workflow-core
 *
 * Read from package-lock.json, not `npm sbom`: that checks the whole
 * installed tree, so one workspace not yet linked into node_modules — a new
 * private site, say — failed every package's build (ESBOMPROBLEMS). The
 * lockfile has what an SBOM needs: each dependency's version, licence,
 * tarball and integrity hash, resolved the way Node resolves them. Author,
 * description and links come from the installed package.json when it's
 * there, and are left out when it isn't.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const folder = process.argv[2];
if (!folder) throw new Error('Usage: node scripts/sbom.mjs <package folder>');
const location = `packages/${folder}`;
const manifest = JSON.parse(readFileSync(join(root, location, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
const entries = lock.packages ?? {};
if (!entries[location]) throw new Error(`${location} isn't in package-lock.json: run npm install`);

/** Where Node would find `name` from a package at `from`: its own node_modules, then each one above it. */
function resolve(name, from) {
  for (let base = from; ; ) {
    const at = `${base ? `${base}/` : ''}node_modules/${name}`;
    const entry = entries[at];
    // A workspace sibling is a link to its folder, where its own dependencies resolve from.
    if (entry) return entry.link ? { at: entry.resolved, entry: entries[entry.resolved] } : { at, entry };
    if (!base) return null;
    const up = base.lastIndexOf('/node_modules/');
    base = up >= 0 ? base.slice(0, up) : '';
  }
}

const purlOf = (name, version) => `pkg:npm/${name.replace('@', '%40')}@${version}`;
const licenses = (license) => (license ? [/^[\w.+-]+$/.test(license) ? { license: { id: license } } : { license: { name: license } }] : undefined);
const url = (v) => (typeof v === 'string' ? v : v?.url);

const components = new Map();
const graph = new Map();
const subject = `${manifest.name}@${manifest.version}`;

/** Adds the production dependencies of the package at `at` (`deps`, from its lockfile entry), and theirs. */
function walk(ref, at, deps) {
  const refs = [];
  for (const name of Object.keys(deps).sort()) {
    const found = resolve(name, at);
    // An optional dependency for another platform isn't installed: it isn't in the tree either.
    if (!found?.entry) continue;
    const { entry } = found;
    const version = entry.version;
    const id = `${name}@${version}`;
    refs.push(id);
    if (components.has(id)) continue;
    const installed = join(root, found.at, 'package.json');
    const meta = existsSync(installed) ? JSON.parse(readFileSync(installed, 'utf8')) : {};
    const hash = /^sha512-(.+)$/.exec(entry.integrity ?? '')?.[1];
    components.set(id, {
      'bom-ref': id,
      type: 'library',
      name,
      version,
      scope: 'required',
      // "Name <email> (url)" as npm's own SBOM gives it: the name.
      ...(meta.author ? { author: (typeof meta.author === 'string' ? meta.author : meta.author.name ?? '').replace(/\s*[<(].*$/, '') } : {}),
      ...(meta.description ? { description: meta.description } : {}),
      purl: purlOf(name, version),
      externalReferences: [
        entry.resolved?.startsWith('http') && { type: 'distribution', url: entry.resolved },
        url(meta.repository) && { type: 'vcs', url: url(meta.repository) },
        meta.homepage && { type: 'website', url: meta.homepage },
        url(meta.bugs) && { type: 'issue-tracker', url: url(meta.bugs) },
      ].filter(Boolean),
      ...(hash ? { hashes: [{ alg: 'SHA-512', content: Buffer.from(hash, 'base64').toString('hex') }] } : {}),
      ...(licenses(entry.license ?? meta.license) ? { licenses: licenses(entry.license ?? meta.license) } : {}),
    });
    graph.set(id, []);
    walk(id, found.at, { ...entry.dependencies, ...entry.optionalDependencies });
  }
  graph.set(ref, refs);
}

const own = entries[location];
walk(subject, location, { ...own.dependencies, ...own.optionalDependencies });

const bom = {
  $schema: 'http://cyclonedx.org/schema/bom-1.5.schema.json',
  bomFormat: 'CycloneDX',
  specVersion: '1.5',
  serialNumber: `urn:uuid:${randomUUID()}`,
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    lifecycles: [{ phase: 'build' }],
    tools: [{ vendor: 'KraftWizard', name: 'scripts/sbom.mjs', version: '2' }],
    component: {
      'bom-ref': subject,
      type: 'library',
      name: manifest.name,
      version: manifest.version,
      description: manifest.description,
      purl: purlOf(manifest.name, manifest.version),
      licenses: [manifest.license === 'MIT' ? { license: { id: 'MIT' } } : { license: { name: manifest.license } }],
    },
  },
  components: [...components.values()].sort((a, b) => a['bom-ref'].localeCompare(b['bom-ref'])),
  dependencies: [...graph].map(([ref, dependsOn]) => ({ ref, dependsOn })).sort((a, b) => a.ref.localeCompare(b.ref)),
};
mkdirSync(join(root, location, 'dist'), { recursive: true });
writeFileSync(join(root, location, 'dist', 'sbom.cdx.json'), `${JSON.stringify(bom, null, 2)}\n`);
console.log(`dist/sbom.cdx.json: ${bom.components.length} components`);
