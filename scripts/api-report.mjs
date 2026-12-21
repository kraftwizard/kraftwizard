#!/usr/bin/env node
/**
 * The public API of every published package, as a reviewed file (ARCH-06).
 *
 * Each export is a semver commitment, and nothing showed what the packages
 * export: core alone had grown to ~120 values, among them dead and internal
 * ones. This lists every export of every entry point, by name and kind, from
 * the built declarations — what a consumer sees — into `api-report.md` in each
 * package, with each export's signature (G-37): a function's parameters and
 * result, an interface's members, a type's definition. CI fails when the
 * exports or a signature differ from the committed report, so a change to
 * the surface — a renamed export or a narrowed parameter type — is a
 * reviewed change to that file.
 *
 *   npm run api:report            check (after `npm run build`)
 *   npm run api:report -- --update  rewrite the reports
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const update = process.argv.includes('--update');

/** Entry points with types, per package — as `scripts/attw.mjs` checks them. */
const PACKAGES = {
  core: ['.', './server', './server/validate', './locales'],
  components: ['.', './google-map', './catalogue'],
  builder: ['.', './pdf-export', './server', './locales/es'],
  expressions: ['.', './checks'],
  'sanitize-dompurify': ['.'],
  'workflow-core': ['.', './runtime', './git', './ops', './mcp', './partners', './sandbox', './steps', './postgres', './webhooks', './testing'],
  'workflow-builder': ['.', './ops', './element', './ai', './locales/fr', './locales/de', './locales/pt-BR', './locales/ar', './locales/he'],
};

/** The declaration file an `import` of `entry` resolves to. */
function typesOf(pkgDir, entry) {
  const manifest = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  const target = manifest.exports?.[entry];
  const types = target?.import?.types ?? target?.types;
  if (!types) throw new Error(`${manifest.name}: no import types for "${entry}"`);
  return join(pkgDir, types);
}

/** The kind a consumer would call an export. */
function kindOf(checker, symbol) {
  const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
  const f = target.flags;
  if (f & ts.SymbolFlags.Class) return 'class';
  if (f & ts.SymbolFlags.Function) return 'function';
  if (f & ts.SymbolFlags.Enum) return 'enum';
  if (f & ts.SymbolFlags.Variable) return 'const';
  if (f & ts.SymbolFlags.Interface) return 'interface';
  if (f & ts.SymbolFlags.TypeAlias) return 'type';
  if (f & ts.SymbolFlags.Module) return 'namespace';
  return 'other';
}

const FORMAT = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseSingleQuotesForStringLiteralType | ts.TypeFormatFlags.WriteArrowStyleSignature;

/** Each declaration chunk's export aliases (`export { StartOptions as S }`), by file. */
const aliases = new Map();
function realName(file, alias) {
  if (!aliases.has(file)) {
    const map = new Map();
    const src = existsSync(`${file}.d.ts`) ? readFileSync(`${file}.d.ts`, 'utf8') : '';
    for (const m of src.matchAll(/export\s*(?:type\s*)?\{([^}]*)\}/g)) {
      for (const part of m[1].split(',')) {
        const [name, as] = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/);
        if (name) map.set((as ?? name).trim(), name.trim());
      }
    }
    aliases.set(file, map);
  }
  return aliases.get(file).get(alias) ?? alias;
}

/**
 * A type the entry doesn't export is printed as `import("/abs/dist/chunk-hash").X`, with the
 * bundler's one-letter alias: machine- and build-specific. Write the type's own name instead.
 */
const portable = (s) => s.replace(/import\("([^"]+)"\)\.([A-Za-z_$][\w$]*)/g, (_, file, alias) => realName(file, alias));

/** What a consumer can rely on about an export, as one line: members, parameters and results, a type's definition. */
function signatureOf(checker, symbol) {
  const t = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
  const at = t.declarations?.[0];
  const text = (type) => portable(checker.typeToString(type, at, FORMAT).replace(/\s+/g, ' '));
  // Private and protected members aren't part of the surface.
  const visible = (p) => !(p.declarations ?? []).some((d) => ts.getCombinedModifierFlags(d) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected));
  const members = (type) =>
    checker
      .getPropertiesOfType(type)
      .filter(visible)
      .map((p) => `${p.name}${p.flags & ts.SymbolFlags.Optional ? '?' : ''}: ${text(checker.getTypeOfSymbolAtLocation(p, at ?? p.declarations?.[0]))}`)
      .sort()
      .join('; ');
  if (t.flags & ts.SymbolFlags.Class) {
    const statics = checker.getTypeOfSymbolAtLocation(t, at);
    const ctor = statics.getConstructSignatures().map((sig) => `new (${sig.parameters.map((p) => `${p.name}: ${text(checker.getTypeOfSymbolAtLocation(p, at))}`).join(', ')})`);
    return `${ctor.join(' | ')} { ${members(checker.getDeclaredTypeOfSymbol(t))} }`;
  }
  if (t.flags & ts.SymbolFlags.Interface) return `{ ${members(checker.getDeclaredTypeOfSymbol(t))} }`;
  if (t.flags & ts.SymbolFlags.TypeAlias) return portable(checker.typeToString(checker.getDeclaredTypeOfSymbol(t), at, FORMAT | ts.TypeFormatFlags.InTypeAlias).replace(/\s+/g, ' '));
  if (t.flags & ts.SymbolFlags.Enum) return (t.exports ? [...t.exports.keys()] : []).join(' | ');
  if (t.flags & (ts.SymbolFlags.Function | ts.SymbolFlags.Variable)) return text(checker.getTypeOfSymbolAtLocation(t, at));
  if (t.flags & ts.SymbolFlags.Module) return checker.getExportsOfModule(t).map((x) => x.name).sort().join(', ');
  return '';
}

/** `[name, kind, signature]` for every export of a declaration file, sorted. */
function exportsOf(file) {
  const program = ts.createProgram([file], {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    // As consumers compile: without `strict`, `string | null` printed as
    // `string` and an optional parameter's `| undefined` went missing, so the
    // report hid exactly the nullability a consumer has to handle.
    strict: true,
    skipLibCheck: true,
    noEmit: true,
  });
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(file);
  const module = source && checker.getSymbolAtLocation(source);
  if (!module) throw new Error(`Could not read ${file}`);
  return checker
    .getExportsOfModule(module)
    .map((symbol) => [symbol.name, kindOf(checker, symbol), signatureOf(checker, symbol)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function report(name, entries) {
  const lines = [
    `# ${name} — public API`,
    '',
    'Every export, by entry point, with its signature. Generated from the built',
    'declarations by `npm run api:report -- --update`; CI fails when the exports',
    'or their signatures differ from this file, so a change to the public API is',
    'a reviewed change here. Each line is a semver commitment.',
  ];
  for (const [entry, exports] of entries) {
    const specifier = entry === '.' ? name : `${name}/${entry.slice(2)}`;
    lines.push('', `## \`${specifier}\``, '', `${exports.length} exports.`, '', '| Export | Kind |', '|---|---|');
    for (const [exported, kind] of exports) lines.push(`| \`${exported}\` | ${kind} |`);
    lines.push('', '<details><summary>Signatures</summary>', '', '```ts');
    for (const [exported, , signature] of exports) lines.push(`${exported}: ${signature}`);
    lines.push('```', '', '</details>');
  }
  return `${lines.join('\n')}\n`;
}

/** Names in `a` and not in `b`, from two reports. */
const missingFrom = (a, b) => {
  const names = (text) => new Set([...text.matchAll(/^\| `([^`]+)` \| (\w+) \|$/gm)].map((m) => `${m[1]} (${m[2]})`));
  const other = names(b);
  return [...names(a)].filter((line) => !other.has(line));
};

let failed = false;
for (const [dir, entries] of Object.entries(PACKAGES)) {
  const pkgDir = join(root, 'packages', dir);
  const { name } = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  const text = report(
    name,
    entries.map((entry) => [entry, exportsOf(typesOf(pkgDir, entry))])
  );
  const file = join(pkgDir, 'api-report.md');
  const committed = existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (text === committed) {
    console.log(`✓ ${name}`);
  } else if (update) {
    writeFileSync(file, text);
    console.log(`✎ ${name}: api-report.md updated`);
  } else {
    failed = true;
    const added = missingFrom(text, committed);
    const removed = missingFrom(committed, text);
    console.error(`✗ ${name}: the exports differ from api-report.md`);
    if (added.length) console.error(`  added:   ${added.join(', ')}`);
    if (removed.length) console.error(`  removed: ${removed.join(', ')}`);
    const sigs = (t) => new Map([...t.matchAll(/^(\w+): (.*)$/gm)].map((m) => [m[1], m[2]]));
    const was = sigs(committed);
    const changed = [...sigs(text)].filter(([n, sig]) => was.has(n) && was.get(n) !== sig).map(([n]) => n);
    if (changed.length) console.error(`  signature changed: ${changed.join(', ')}`);
    if (!committed) console.error('  (no report yet)');
  }
}

if (failed) {
  console.error('\nIf the change is intended, run `npm run api:report -- --update` and commit the reports.');
  process.exit(1);
}
