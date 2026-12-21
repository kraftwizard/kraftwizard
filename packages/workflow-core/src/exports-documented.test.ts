/**
 * Every public export of the package's entry points carries a TSDoc comment
 * (DEV-02), so the reference docs, editor hovers and api-report never show a
 * bare name. Re-exports are followed to their declaration.
 */
import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import ts from 'typescript';

const SDK = resolve(import.meta.dirname, '../../..');
const ENTRIES = ['src/index.ts', 'src/runtime-entry/index.ts', 'src/git/index.ts', 'src/ops/index.ts', 'src/mcp/index.ts', 'src/partners/index.ts', 'src/sandbox/index.ts', 'src/steps-external/index.ts', 'src/postgres/index.ts', 'src/webhooks/index.ts', 'src/testing/index.ts'].map((f) =>
  resolve(import.meta.dirname, '..', f)
);

const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  resolveJsonModule: true,
  allowImportingTsExtensions: true,
  types: ['node'],
  baseUrl: SDK,
  paths: {
    '@kraftwizard/forms-core': ['packages/core/src'],
    '@kraftwizard/forms-core/*': ['packages/core/src/*'],
    '@kraftwizard/forms-components': ['packages/components/src'],
    '@kraftwizard/forms-components/*': ['packages/components/src/*'],
    '@kraftwizard/forms-builder': ['packages/builder/src'],
    '@kraftwizard/forms-builder/*': ['packages/builder/src/*'],
    '@kraftwizard/forms-themes': ['packages/themes/src'],
    '@kraftwizard/forms-themes/*': ['packages/themes/src/*'],
    '@kraftwizard/expressions': ['packages/expressions/src'],
    '@kraftwizard/expressions/*': ['packages/expressions/src/*'],
    '@kraftwizard/sanitize-dompurify': ['packages/sanitize-dompurify/src'],
    '@kraftwizard/workflow-core': ['packages/workflow-core/src'],
    '@kraftwizard/workflow-core/schema.json': ['packages/workflow-core/schema.json'],
    '@kraftwizard/workflow-core/*': ['packages/workflow-core/src/*'],
    '@kraftwizard/workflow-builder': ['packages/workflow-builder/src'],
    '@kraftwizard/workflow-builder/*': ['packages/workflow-builder/src/*'],
  },
};

/**
 * Whether a module documents itself: its first comment is a `/** … *\/` with
 * text and a `@module` tag. TypeScript attaches no comment to `export * as ns`,
 * so a namespace export is documented by the module it exports.
 */
const moduleHeader = (file: ts.SourceFile) => {
  const header = /^\s*\/\*\*([\s\S]*?)\*\//.exec(file.text)?.[1] ?? '';
  return /@module\b/.test(header) && /[A-Za-z]{3}/.test(header.replace(/@module\b/, ''));
};

/** `entry: name` for every export of the entry points with no documentation comment. */
function undocumented(entries: string[]): string[] {
  const program = ts.createProgram(entries, options);
  const checker = program.getTypeChecker();
  const missing: string[] = [];
  for (const entry of entries) {
    const file = program.getSourceFile(entry)!;
    const module = checker.getSymbolAtLocation(file)!;
    for (const exported of checker.getExportsOfModule(module)) {
      if (exported.getDocumentationComment(checker).length) continue;
      const target = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
      if (target.getDocumentationComment(checker).length) continue;
      const decl = target.declarations?.[0];
      if (decl && ts.isSourceFile(decl) && moduleHeader(decl)) continue;
      const where = decl ? `${decl.getSourceFile().fileName.replace(SDK + '/', '')}:${decl.getSourceFile().getLineAndCharacterOfPosition(decl.getStart()).line + 1}` : '?';
      missing.push(`${entry.replace(SDK + '/', '')}: ${exported.name} (${where})`);
    }
  }
  return missing;
}

describe('exported API (DEV-02)', () => {
  it('documents every export of every entry point', () => {
    expect(undocumented(ENTRIES)).toEqual([]);
  }, 60_000);
});
