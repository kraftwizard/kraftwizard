#!/usr/bin/env node
/**
 * The release plan (G-10). Changesets bumps a package **major** when a peer
 * dependency's next version leaves its range: workflow-core going 0.1.0 →
 * 0.2.0 takes the builder's `^0.1.0` peer out of range, so the builder — and,
 * linked, core too — would publish 1.0.0. Before planning, each internal peer
 * range is moved to the version its package is about to get from its own
 * changesets (and its linked group's), so the plan shows the bumps the
 * changesets ask for.
 *
 *   node scripts/release-plan.mjs --check     the plan, on a copy; fails on a major for any 0.x package,
 *                                             and on a minor or major release with no summary
 *   node scripts/release-plan.mjs --version   moves the peer ranges, runs `changeset version` (npm run version),
 *                                             then puts each summary at the top of its release's notes
 *
 * A minor or major release has a short summary a reader can take in, written
 * beforehand in `release-summaries/<package>.md` (`forms-core.md` for
 * `@kraftwizard/forms-core`): not under `.changeset/`, where Changesets reads a
 * folder as an old-style changeset. `--version` puts it first under the release's
 * heading, with the changesets' list after it under "Details", and deletes the
 * file, which the release consumes as it does the changesets.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2];
if (mode !== '--check' && mode !== '--version') {
  console.error('Usage: release-plan.mjs --check | --version');
  process.exit(2);
}
const changesetBin = join(root, 'node_modules', '.bin', 'changeset');
/** A package's release summary, written before the release. */
const summaryFile = (dir, name) => join(dir, 'release-summaries', `${name.replace(/^@kraftwizard\//, '')}.md`);
const needsSummary = (type) => type === 'minor' || type === 'major';
const RANK = { patch: 1, minor: 2, major: 3 };

function packagesIn(dir) {
  return readdirSync(join(dir, 'packages'))
    .filter((d) => existsSync(join(dir, 'packages', d, 'package.json')))
    .map((d) => ({ file: join(dir, 'packages', d, 'package.json'), json: JSON.parse(readFileSync(join(dir, 'packages', d, 'package.json'), 'utf8')) }));
}

/**
 * Each package's bump from the pending changesets, raised to its group's
 * highest: in a linked group only the packages that have a changeset, in a
 * fixed group every member, as Changesets releases them.
 */
function plannedBumps(dir) {
  const bumps = new Map();
  const cs = join(dir, '.changeset');
  for (const f of readdirSync(cs).filter((f) => f.endsWith('.md') && f !== 'README.md')) {
    const front = /^---\n([\s\S]*?)\n---/.exec(readFileSync(join(cs, f), 'utf8'));
    for (const line of front ? front[1].split('\n') : []) {
      const m = /^\s*["']?([^"':]+)["']?\s*:\s*(patch|minor|major)\s*$/.exec(line);
      if (m && RANK[m[2]] > (RANK[bumps.get(m[1])] ?? 0)) bumps.set(m[1], m[2]);
    }
  }
  const config = JSON.parse(readFileSync(join(cs, 'config.json'), 'utf8'));
  for (const group of config.linked ?? []) {
    const top = group.map((p) => bumps.get(p)).sort((a, b) => (RANK[b] ?? 0) - (RANK[a] ?? 0))[0];
    if (top) for (const p of group) if (bumps.has(p)) bumps.set(p, top);
  }
  for (const group of config.fixed ?? []) {
    const top = group.map((p) => bumps.get(p)).sort((a, b) => (RANK[b] ?? 0) - (RANK[a] ?? 0))[0];
    if (top) for (const p of group) bumps.set(p, top);
  }
  return bumps;
}

function bump(version, type) {
  const [major, minor, patch] = version.split('-')[0].split('.').map(Number);
  // In 0.x a breaking change is a minor; changesets bumps 0.x the same way, by type.
  if (type === 'major') return `${major + 1}.0.0`;
  if (type === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/** Moves every internal peer range to the version its package is about to get. Returns what changed. */
function alignPeers(dir) {
  const pkgs = packagesIn(dir);
  const bumps = plannedBumps(dir);
  const next = new Map(pkgs.filter((p) => bumps.has(p.json.name)).map((p) => [p.json.name, bump(p.json.version, bumps.get(p.json.name))]));
  const changed = [];
  for (const p of pkgs) {
    let touched = false;
    for (const [dep, range] of Object.entries(p.json.peerDependencies ?? {})) {
      if (!next.has(dep)) continue;
      const want = `^${next.get(dep)}`;
      if (range === want) continue;
      p.json.peerDependencies[dep] = want;
      changed.push(`${p.json.name}: peer ${dep} ${range} → ${want}`);
      touched = true;
    }
    if (touched) writeFileSync(p.file, `${JSON.stringify(p.json, null, 2)}\n`);
  }
  return changed;
}

/**
 * Puts each package's summary first under the heading `changeset version` just
 * wrote, the changesets' list after it under "Details", and deletes the summary.
 */
function insertSummaries(dir) {
  for (const p of packagesIn(dir)) {
    const file = summaryFile(dir, p.json.name);
    const log = join(dirname(p.file), 'CHANGELOG.md');
    if (!existsSync(file) || !existsSync(log)) continue;
    const text = readFileSync(log, 'utf8');
    const heading = `## ${p.json.version}\n`;
    const at = text.indexOf(heading);
    if (at < 0) {
      console.log(`${p.json.name}: no ${p.json.version} release in its changelog; its summary stays for the next one`);
      continue;
    }
    const start = at + heading.length;
    const next = text.indexOf('\n## ', start);
    const end = next < 0 ? text.length : next + 1;
    // The changesets' own sub-headings (### Minor Changes…) go a level down, under Details.
    const details = text.slice(start, end).trim().replace(/^### /gm, '#### ');
    const summary = readFileSync(file, 'utf8').trim();
    writeFileSync(log, `${text.slice(0, start)}\n${summary}\n\n### Details\n\n${details}\n${next < 0 ? '' : '\n'}${text.slice(end)}`);
    rmSync(file);
    console.log(`${p.json.name} ${p.json.version}: summary added to CHANGELOG.md`);
  }
}

if (mode === '--version') {
  for (const c of alignPeers(root)) console.log(c);
  execFileSync(changesetBin, ['version'], { cwd: root, stdio: 'inherit' });
  insertSummaries(root);
  process.exit(0);
}

// --check: plan on a copy, so the working tree is never touched.
const copy = mkdtempSync(join(tmpdir(), 'kw-release-'));
try {
  cpSync(join(root, 'package.json'), join(copy, 'package.json'));
  cpSync(join(root, '.changeset'), join(copy, '.changeset'), { recursive: true });
  for (const p of packagesIn(root)) {
    const to = join(copy, 'packages', p.file.split('/packages/')[1]);
    mkdirSync(dirname(to), { recursive: true });
    cpSync(p.file, to);
  }
  const git = (...a) => execFileSync('git', a, { cwd: copy, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  git('-c', 'user.email=release@check', '-c', 'user.name=release-check', 'add', '-A');
  git('-c', 'user.email=release@check', '-c', 'user.name=release-check', 'commit', '-q', '-m', 'plan');
  const aligned = alignPeers(copy);
  execFileSync(changesetBin, ['status', '--output', 'plan.json'], { cwd: copy, stdio: 'ignore' });
  const plan = JSON.parse(readFileSync(join(copy, 'plan.json'), 'utf8'));
  const bad = [];
  const unsummarised = [];
  for (const r of plan.releases) {
    console.log(`${r.type.padEnd(5)} ${r.name} ${r.oldVersion} → ${r.newVersion}`);
    if (r.type === 'major' && r.oldVersion.startsWith('0.')) bad.push(r.name);
    const summary = summaryFile(root, r.name);
    if (needsSummary(r.type) && (!existsSync(summary) || !readFileSync(summary, 'utf8').trim())) unsummarised.push(r.name);
  }
  for (const c of aligned) console.log(`(release:version moves ${c})`);
  if (bad.length) {
    console.error(`\nA 0.x package would get a major release: ${bad.join(', ')}. In 0.x a breaking change is a minor changeset.`);
    process.exit(1);
  }
  if (unsummarised.length) {
    console.error(`\nA minor or major release needs a summary at the top of its notes: write ${unsummarised.map((n) => `release-summaries/${n.replace(/^@kraftwizard\//, '')}.md`).join(', ')}.`);
    process.exit(1);
  }
  console.log('\nNo major release planned for a 0.x package, and every minor or major release has its summary.');
} finally {
  rmSync(copy, { recursive: true, force: true });
}
