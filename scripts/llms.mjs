#!/usr/bin/env node
/**
 * AI-readable docs for a workflow package (AI-02): `dist/llms.txt`, an index
 * in the llmstxt.org shape, and `dist/llms-full.txt`, every doc page as one
 * plain-text file. Written at build time from the package's README, `docs/`
 * and `spec/`, so each release carries the docs of exactly that version.
 *
 *   node scripts/llms.mjs <package folder>     e.g. workflow-core
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const folder = process.argv[2];
if (!folder) throw new Error('Usage: node scripts/llms.mjs <package folder>');
const dir = join(root, 'packages', folder);
const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));

/** Markdown pages in a folder, in a stable order, with their first heading as title. */
function pages(sub) {
  const at = join(dir, sub);
  if (!existsSync(at)) return [];
  return readdirSync(at)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => {
      const text = readFileSync(join(at, f), 'utf8');
      const title = /^#\s+(.+)$/m.exec(text)?.[1] ?? f;
      // The first paragraph line outside headings, quotes, tables, comments and code blocks.
      let fenced = false;
      const summary =
        text.split('\n').find((l) => {
          if (l.startsWith('```')) fenced = !fenced;
          return !fenced && l.trim() && !/^(#|>|\||```|<!--|\s)/.test(l);
        })?.trim() ?? '';
      return { path: `${sub}/${f}`, title, summary: summary.length > 160 ? `${summary.slice(0, 157)}…` : summary, text };
    });
}

const readme = { path: 'README.md', title: manifest.name, text: readFileSync(join(dir, 'README.md'), 'utf8') };
const security = existsSync(join(dir, 'SECURITY.md')) ? [{ path: 'SECURITY.md', title: 'Security policy', summary: 'Reporting vulnerabilities, response times and the CRA timelines.', text: readFileSync(join(dir, 'SECURITY.md'), 'utf8') }] : [];
const docs = pages('docs');
const spec = pages('spec');
const line = (p) => `- [${p.title}](${p.path})${p.summary ? `: ${p.summary}` : ''}`;

const index = [
  `# ${manifest.name}`,
  '',
  `> ${manifest.description}. Version ${manifest.version}; licence: ${manifest.license === 'MIT' ? 'MIT' : 'commercial, see LICENSE.md'}.`,
  '',
  `Paths are relative to the package root (\`node_modules/${manifest.name}/\`). The full text of every page is in \`dist/llms-full.txt\`.`,
  '',
  '## Docs',
  '',
  `- [README](README.md): install and first use`,
  ...docs.map(line),
  ...security.map(line),
  ...(spec.length ? ['', '## Specification', '', ...spec.map(line)] : []),
  '',
].join('\n');

const full = [readme, ...docs, ...security, ...spec]
  .map((p) => `<!-- ${manifest.name}/${p.path} -->\n\n${p.text.trim()}\n`)
  .join('\n\n---\n\n');

mkdirSync(join(dir, 'dist'), { recursive: true });
writeFileSync(join(dir, 'dist', 'llms.txt'), index);
writeFileSync(join(dir, 'dist', 'llms-full.txt'), `# ${manifest.name} ${manifest.version} — full documentation\n\n${full}`);
console.log(`dist/llms.txt and dist/llms-full.txt: ${1 + docs.length + security.length + spec.length} pages`);
