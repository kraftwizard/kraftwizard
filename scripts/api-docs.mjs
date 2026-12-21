#!/usr/bin/env node
/**
 * The API reference (DOC-11): every export of every published package, by
 * entry point, with its declaration as the published `.d.ts` gives it and its
 * TSDoc — description, parameters, results, examples, deprecations. Generated
 * from the built declarations into `api-reference/`, beside the packages
 * rather than in them, so it isn't published. CI fails when a file differs
 * from what the build would write, so it can't go stale.
 *
 *   npm run api:docs               check (after `npm run build`)
 *   npm run api:docs -- --update   rewrite the reference
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'api-reference');
const update = process.argv.includes('--update');

/** Every published package's entry points with types, in the order a reader meets them. */
function entriesOf(dir) {
  const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const entries = Object.entries(manifest.exports ?? {})
    .filter(([key, target]) => !key.includes('*') && !/\.(css|json)$/.test(key) && key !== './package.json' && (target?.import?.types ?? target?.types))
    .map(([key, target]) => ({ key, types: join(dir, target.import?.types ?? target.types) }));
  return { manifest, entries };
}

const packages = readdirSync(join(root, 'packages'))
  .map((d) => join(root, 'packages', d))
  .filter((d) => existsSync(join(d, 'package.json')) && !JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')).private)
  .map(entriesOf)
  .filter((p) => p.entries.length)
  .sort((a, b) => a.manifest.name.localeCompare(b.manifest.name));

const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });

/** A declaration as the `.d.ts` has it, without its comments and bodies. */
function declarationText(node) {
  const text = printer.printNode(ts.EmitHint.Unspecified, node, node.getSourceFile()).trim();
  return text.replace(/^export\s+(declare\s+)?/, '').replace(/^declare\s+/, '');
}

/** The kind a consumer would call an export. */
function kindOf(symbol) {
  const f = symbol.flags;
  if (f & ts.SymbolFlags.Class) return 'class';
  if (f & ts.SymbolFlags.Function) return 'function';
  if (f & ts.SymbolFlags.Enum) return 'enum';
  if (f & ts.SymbolFlags.Variable) return 'const';
  if (f & ts.SymbolFlags.Interface) return 'interface';
  if (f & ts.SymbolFlags.TypeAlias) return 'type';
  if (f & ts.SymbolFlags.Module) return 'namespace';
  return 'export';
}

/** `{@link X}` and `{@link X | text}` as the name in code: the reference has a heading for every export. */
const links = (s) => s.replace(/\{@link(?:code|plain)?\s+([^}|\s]+)(?:\s*\|\s*([^}]+))?\s*\}/g, (_, name, label) => (label ? `${label.trim()} (\`${name}\`)` : `\`${name}\``));

/** TSDoc tags as Markdown: parameters and results as a list, examples as code. */
function tagsText(tags) {
  const lines = [];
  const text = (t) => links(ts.displayPartsToString(t.text ?? []).trim());
  const params = tags.filter((t) => t.name === 'param');
  if (params.length) {
    lines.push('**Parameters:**', '');
    for (const t of params) {
      const [name, ...rest] = text(t).split(/\s+/);
      lines.push(`- \`${name}\`${rest.length ? ` — ${rest.join(' ').replace(/^-\s*/, '')}` : ''}`);
    }
    lines.push('');
  }
  for (const t of tags) {
    if (t.name === 'returns') lines.push(`**Returns:** ${text(t)}`, '');
    else if (t.name === 'deprecated') lines.push(`**Deprecated.** ${text(t)}`, '');
    else if (t.name === 'throws') lines.push(`**Throws:** ${text(t)}`, '');
    else if (t.name === 'example') {
      const body = text(t).replace(/^```\w*\n?|```$/g, '').trim();
      lines.push('**Example:**', '', '```ts', body, '```', '');
    } else if (t.name === 'see') lines.push(`**See:** ${text(t)}`, '');
  }
  return lines;
}

/** The Markdown for one entry point's exports. */
function entryDoc(manifest, { key, types }) {
  const program = ts.createProgram([types], { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, skipLibCheck: true, noEmit: true });
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(types);
  const module = source && checker.getSymbolAtLocation(source);
  if (!module) throw new Error(`${manifest.name}: could not read ${relative(root, types)}`);
  const id = key === '.' ? manifest.name : `${manifest.name}/${key.slice(2)}`;
  const lines = [`## \`${id}\``, ''];
  const exports = checker.getExportsOfModule(module).sort((a, b) => a.name.localeCompare(b.name));
  if (!exports.length) lines.push('No exports.', '');
  for (const exported of exports) {
    const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const decls = (symbol.declarations ?? []).filter((d) => !ts.isSourceFile(d));
    lines.push(`### ${exported.name}`, '', `*${kindOf(symbol)}*`, '');
    const doc = links(ts.displayPartsToString(symbol.getDocumentationComment(checker)).trim());
    if (doc) lines.push(doc, '');
    const code = decls
      .map((d) => (ts.isVariableDeclaration(d) ? d.parent.parent : d))
      .map((d) => declarationText(d))
      // The bundler may name a declaration differently from its export; the reader knows it by the export's name.
      .map((t) => (exported.name !== symbol.name ? t.replace(new RegExp(`\\b${symbol.name}\\b`), exported.name) : t));
    if (code.length) lines.push('```ts', ...new Set(code), '```', '');
    lines.push(...tagsText(symbol.getJsDocTags(checker)));
  }
  return lines;
}

const expected = new Map();
for (const { manifest, entries } of packages) {
  const lines = [
    `# ${manifest.name} API reference`,
    '',
    `${manifest.description ?? ''}`.trim(),
    '',
    'Every export of every entry point, with its declaration and documentation,',
    'generated from the published types by `npm run api:docs -- --update`. Not',
    'published: it lives beside the packages, and CI checks it is current.',
    '',
    ...entries.map(({ key }) => `- [\`${key === '.' ? manifest.name : `${manifest.name}/${key.slice(2)}`}\`](#${(key === '.' ? manifest.name : `${manifest.name}/${key.slice(2)}`).replace(/[@/.]/g, '').toLowerCase()})`),
    '',
  ];
  for (const entry of entries) lines.push(...entryDoc(manifest, entry));
  expected.set(`${manifest.name.replace(/^@kraftwizard\//, '')}.md`, `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`);
}
expected.set(
  'README.md',
  [
    '# KraftWizard API reference',
    '',
    'Generated from each published package\'s types by `npm run api:docs -- --update`, and checked in CI. Not published.',
    '',
    ...packages.map(({ manifest }) => `- [\`${manifest.name}\`](${manifest.name.replace(/^@kraftwizard\//, '')}.md)`),
    '',
  ].join('\n'),
);

if (update) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [file, text] of expected) writeFileSync(join(out, file), text);
  console.log(`api-reference/: ${expected.size} files written`);
} else {
  const stale = [...expected].filter(([file, text]) => !existsSync(join(out, file)) || readFileSync(join(out, file), 'utf8') !== text).map(([file]) => file);
  const extra = existsSync(out) ? readdirSync(out).filter((f) => !expected.has(f)) : [];
  if (stale.length || extra.length) {
    console.error(`api-reference/ is out of date: ${[...stale, ...extra.map((f) => `${f} (no package)`)].join(', ')}`);
    console.error('Run `npm run api:docs -- --update` after `npm run build` and commit the result.');
    process.exit(1);
  }
  console.log(`api-reference/: ${expected.size} files current`);
}
