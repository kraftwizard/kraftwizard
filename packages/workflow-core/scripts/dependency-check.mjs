#!/usr/bin/env node
/**
 * Dependency hygiene (TRU-12) for both workflow packages: every package that
 * ships with workflow-core or workflow-builder — their dependencies and peer
 * dependencies, transitively — is permissively licensed, and, with `--audit`,
 * none has a high or critical advisory. Exits 1 on either.
 *
 *   node scripts/dependency-check.mjs            licences (offline; every pull request)
 *   node scripts/dependency-check.mjs --audit    licences, then `npm audit` (needs the registry; nightly)
 *   node scripts/dependency-check.mjs --json     the licence report as JSON
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SDK = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const PACKAGES = ['workflow-core', 'workflow-builder'];

/** Copyleft, weak copyleft and non-commercial licences, by SPDX ID prefix. */
const COPYLEFT = /^(?:AGPL|GPL|LGPL|MPL|EPL|EUPL|CDDL|CPL|OSL|SSPL|RPL|QPL|Sleepycat|CECILL|CC-BY-SA|CC-BY-NC|CC-BY-ND|BUSL|Elastic|Commons-Clause)/i;
/** Permissive licences we know, by SPDX ID. Anything else is reported to be looked at. */
const PERMISSIVE = new Set(['MIT', 'MIT-0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Apache-2.0', 'BlueOak-1.0.0', 'CC0-1.0', 'Unlicense', 'Python-2.0', 'Zlib', 'CC-BY-3.0', 'CC-BY-4.0', 'WTFPL']);

/**
 * Whether an SPDX expression lets us ship the package under permissive terms:
 * `A OR B` when either side does, `A AND B` when both do.
 */
export function permissive(expression) {
  const e = String(expression ?? '').trim().replace(/^\((.*)\)$/, '$1');
  if (!e) return false;
  const or = splitTop(e, 'OR');
  if (or.length > 1) return or.some(permissive);
  const and = splitTop(e, 'AND');
  if (and.length > 1) return and.every(permissive);
  const id = e.replace(/\+$/, '').replace(/\s+WITH\s+.*$/, '');
  return !COPYLEFT.test(id) && PERMISSIVE.has(id);
}

/** Splits on a top-level operator, outside parentheses. */
function splitTop(e, op) {
  const out = [];
  let depth = 0;
  let start = 0;
  const tokens = e.split(/(\(|\)|\s+)/);
  let pos = 0;
  for (const t of tokens) {
    if (t === '(') depth++;
    else if (t === ')') depth--;
    else if (depth === 0 && t === op) {
      out.push(e.slice(start, pos).trim());
      start = pos + t.length;
    }
    pos += t.length;
  }
  out.push(e.slice(start).trim());
  return out.filter(Boolean);
}

/** A package's licence as its package.json gives it, in any of the shapes npm has allowed. */
function licenceOf(manifest) {
  const l = manifest.license ?? manifest.licenses;
  if (typeof l === 'string') return l;
  if (Array.isArray(l)) return l.map((x) => (typeof x === 'string' ? x : x?.type)).join(' OR ');
  return l?.type ?? '';
}

/** The folder of `name` as Node resolves it from `from`, or null. */
function resolvePackage(name, from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const p = join(dir, 'node_modules', name);
    if (existsSync(join(p, 'package.json'))) return p;
    if (dirname(dir) === dir) return null;
  }
}

/** Every package shipped with the workflow packages, with its licence and who pulls it in. */
export function shipped() {
  const seen = new Map();
  const visit = (dir, via, peers) => {
    const m = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const deps = { ...m.dependencies, ...(peers ? m.peerDependencies : {}), ...m.optionalDependencies };
    for (const name of Object.keys(deps)) {
      const at = resolvePackage(name, dir);
      const key = at ?? name;
      if (seen.has(key)) continue;
      if (!at) {
        // An optional peer the workspace doesn't install can't be checked here; npm audit still sees it.
        if (!m.peerDependenciesMeta?.[name]?.optional) seen.set(key, { name, version: '?', licence: '', via, missing: true });
        continue;
      }
      const dm = JSON.parse(readFileSync(join(at, 'package.json'), 'utf8'));
      seen.set(key, { name, version: dm.version, licence: licenceOf(dm), via });
      visit(at, `${via} > ${name}`, false);
    }
  };
  for (const p of PACKAGES) visit(join(SDK, 'packages', p), p, true);
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The shipped packages whose licence isn't permissive, or can't be found. */
export function licenceProblems(list = shipped()) {
  return list.filter((d) => d.missing || !permissive(d.licence));
}

const main = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (main) {
  const list = shipped();
  const problems = licenceProblems(list);
  if (process.argv.includes('--json')) console.log(JSON.stringify({ shipped: list, problems }, null, 2));
  else {
    console.log(`${list.length} packages ship with ${PACKAGES.join(' and ')}.`);
    for (const p of problems) console.error(`✗ ${p.name}@${p.version}: ${p.missing ? 'not installed' : `licence “${p.licence || 'none'}”`} (${p.via})`);
  }
  let failed = problems.length > 0;
  if (process.argv.includes('--audit')) {
    try {
      execFileSync('npm', ['audit', '--omit=dev', '--audit-level=high', ...PACKAGES.flatMap((p) => ['--workspace', `packages/${p}`])], { cwd: SDK, stdio: 'inherit' });
    } catch {
      console.error('✗ npm audit found a high or critical advisory');
      failed = true;
    }
  }
  if (!failed) console.log('✓ Every shipped dependency is permissively licensed' + (process.argv.includes('--audit') ? ', with no high or critical advisory.' : '.'));
  process.exit(failed ? 1 : 0);
}
