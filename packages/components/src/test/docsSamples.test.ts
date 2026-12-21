import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import ts from 'typescript';

/**
 * Every TypeScript sample on the docs site compiles against the published
 * types (DOC-01).
 *
 * The samples are strings, so nothing checked them: the site taught props
 * KraftWizard does not have, handlers with the wrong signature and a stylesheet
 * that does not ship, and readers copied them. Each sample is compiled here
 * as a reader would paste it — a whole module as written, a field object as a
 * `FieldDefinition`, a `fields: [...]` excerpt as part of a schema, a JSX
 * excerpt as an expression — against the packages' built declaration files
 * (so build first, as CI does).
 */

const SDK = resolve(__dirname, '../../../..');
const DOCS = join(SDK, 'packages/demo/src/app/docs/sections.tsx');
/** Where the samples are compiled from, so `@kraftwizard/*` resolves as in an app. */
const ROOT = join(SDK, 'packages/demo/__docs_samples__');

interface Sample {
  index: number;
  lang: string;
  code: string;
}

/** The code blocks on the docs page, in order. */
function samples(): Sample[] {
  const source = readFileSync(DOCS, 'utf8');
  const found: Sample[] = [];
  const pattern = /<CodeBlock([^>]*?)code=\{`((?:\\`|[^`])*)`\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    const lang = /lang="([a-z]+)"/.exec(match[1])?.[1] ?? 'tsx';
    const code = match[2].replace(/\\`/g, '`').replace(/\\\$\{/g, '${').replace(/\\\\/g, '\\');
    found.push({ index: found.length + 1, lang, code: code.trim() });
  }
  return found;
}

const READMES = [
  'README.md',
  'packages/core/README.md',
  'packages/components/README.md',
  'packages/builder/README.md',
  'packages/themes/README.md',
  'packages/expressions/README.md',
  'packages/sanitize-dompurify/README.md',
];

/** The TypeScript code blocks in a README, in order. */
function readmeSamples(file: string): Sample[] {
  const source = readFileSync(join(SDK, file), 'utf8');
  return [...source.matchAll(/```(tsx?|ts)\n([\s\S]*?)```/g)].map((match, i) => ({ index: i + 1, lang: 'tsx', code: match[2].trim() }));
}

/** Names the samples use without defining, as a reader's own code would provide them. */
const PREAMBLE = `
import type { FormSchema, FieldDefinition } from '@kraftwizard/forms-core';
declare global {
  const schema: FormSchema;
  const existingSchema: FormSchema;
  const germanSchema: FormSchema;
  const user: { id: string };
  const form: { id: string; schema: FormSchema };
  function handleSubmit(values: Record<string, unknown>): void;
  function saveToDatabase(schema: FormSchema): void;
  function submitToAPI(values: Record<string, unknown>): Promise<void>;
  function showToast(message: string): void;
  function reportError(error: unknown, context?: Record<string, unknown>): void;
  function save(value: unknown): void;
  const fields: FieldDefinition[];
  const json: unknown;
  const RatingField: import('react').ComponentType<any>;
  const notoSansBase64: string;
  const notoSansBoldBase64: string;
  const submittedValues: Record<string, unknown>;
  const process: { env: Record<string, string | undefined> };
  const key: string;
  const a: FormSchema;
  const b: FormSchema;
  const ctx: { values?: Record<string, unknown> };
}
export {};
`;

/** Shipped stylesheets, declared so that importing one that does not exist is an error. */
function stylesheetDeclarations(): string {
  const themes = readdirSync(join(SDK, 'packages/themes/src'))
    .filter((file) => file.endsWith('.css'))
    .map((file) => `@kraftwizard/forms-themes/${file}`);
  return [...themes, '@kraftwizard/forms-components/styles.css', '@kraftwizard/forms-builder/styles.css']
    .map((name) => `declare module '${name}';`)
    .join('\n');
}

/** End index (exclusive) of the bracketed expression starting at `from`, skipping strings and comments. */
function closing(code: string, from: number): number {
  const open = code[from];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  for (let i = from; i < code.length; i++) {
    const ch = code[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      for (i++; i < code.length && code[i] !== ch; i++) if (code[i] === '\\') i++;
    } else if (ch === '/' && code[i + 1] === '/') {
      while (i < code.length && code[i] !== '\n') i++;
    } else if (ch === open) {
      depth++;
    } else if (ch === close && --depth === 0) {
      return i + 1;
    }
  }
  return code.length;
}

/**
 * What an excerpt leaves out and a reader adds: the imports of the API it
 * calls. Only for excerpts; a sample that imports anything must import all
 * it uses.
 */
const EXCERPT_IMPORTS = `
import { KraftForm, registerFieldType, registerAction, registerValidator, registerLocale, setExpressionEvaluator, useFormState, useField, validateSchema, migrateSchema } from '@kraftwizard/forms-core';
import type { FieldDefinition, FormSchema, ConditionalRule } from '@kraftwizard/forms-core';
import { registerAllComponents, toFormData } from '@kraftwizard/forms-components';
import { FormBuilder, BuilderLicense, Palette, Canvas, PropertiesPanel } from '@kraftwizard/forms-builder';
import { downloadFormAsPDF, exportFormToPDF } from '@kraftwizard/forms-builder/pdf-export';
import { evaluateExpression } from '@kraftwizard/expressions';
import { sanitize } from '@kraftwizard/sanitize-dompurify';
`;

/** The keys written at the top level of an object literal's source. */
function topLevelKeys(text: string): string[] {
  const keys: string[] = [];
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      for (i++; i < text.length && text[i] !== ch; i++) if (text[i] === '\\') i++;
    } else if (ch === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
    } else if ('{[('.includes(ch)) {
      depth++;
    } else if ('}])'.includes(ch)) {
      depth--;
    } else if (depth === 1) {
      const key = /^([A-Za-z_$][\w$]*)\s*:/.exec(text.slice(i));
      if (key && !/[\w$]/.test(text[i - 1] ?? '')) {
        keys.push(key[1]);
        i += key[1].length;
      }
    }
  }
  return keys;
}

/** The type an excerpt's object literal is checked against, from its keys. */
function typeOf(objectSource: string): string {
  const keys = topLevelKeys(objectSource);
  if (keys.includes('when') && keys.includes('then')) return 'ConditionalRule';
  if (keys.includes('fields') && keys.includes('id')) return 'FormSchema';
  if (keys.includes('id') && keys.includes('type')) return 'FieldDefinition';
  if (keys.length === 1 && keys[0] === 'when') return "Pick<ConditionalRule, 'when'>";
  if (keys.length === 1 && keys[0] === 'fields') return "Pick<FormSchema, 'fields'>";
  return 'Record<string, unknown>';
}

/** The sample as a compilable module, or `null` for one that is not TypeScript. */
function asModule(sample: Sample): string | null {
  const { code } = sample;
  if (sample.lang !== 'tsx') return null;
  if (/^:root|^@|^npm |^yarn |^pnpm /.test(code)) return null; // CSS and shell
  if (/^interface /.test(code)) return null; // the type, written out for reading
  if (/^(import|export)\s/m.test(code)) return code;
  if (code.startsWith('<')) return `${EXCERPT_IMPORTS}\nexport const __sample = (<>\n${code}\n</>);`;
  // A property excerpt, `fields: [...]` or `when: {...}`: part of an object.
  if (/^[A-Za-z_$][\w$]*\s*:/.test(code)) {
    const object = `{\n${code}\n}`;
    return `${EXCERPT_IMPORTS}\nexport const __sample: ${typeOf(object)} = ${object};`;
  }
  // Object literals, each checked by its keys, and any statements around them.
  let out = EXCERPT_IMPORTS;
  let rest = code;
  let n = 0;
  for (;;) {
    const at = rest.search(/^\{/m);
    if (at < 0) break;
    const end = closing(rest, at);
    const object = rest.slice(at, end);
    out += `${rest.slice(0, at)}export const __object${n++}: ${typeOf(object)} = ${object};`;
    rest = rest.slice(end);
  }
  return out + rest;
}

function compile(modules: Map<string, string>): Map<string, string[]> {
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    noImplicitAny: false,
    noUncheckedSideEffectImports: true,
    skipLibCheck: true,
    noEmit: true,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
    types: [],
  };
  const files = new Map(modules);
  files.set(join(ROOT, 'preamble.d.ts'), PREAMBLE);
  files.set(join(ROOT, 'stylesheets.d.ts'), stylesheetDeclarations());
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile, getSourceFile } = host;
  host.fileExists = (file) => files.has(file) || fileExists.call(host, file);
  host.readFile = (file) => files.get(file) ?? readFile.call(host, file);
  host.getSourceFile = (file, language, onError) =>
    files.has(file) ? ts.createSourceFile(file, files.get(file)!, language, true) : getSourceFile.call(host, file, language, onError);
  const program = ts.createProgram([...files.keys()], options, host);
  const errors = new Map<string, string[]>();
  for (const diagnostic of ts.getPreEmitDiagnostics(program)) {
    const file = diagnostic.file?.fileName ?? '';
    if (!modules.has(file)) continue;
    const list = errors.get(file) ?? [];
    list.push(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
    errors.set(file, list);
  }
  return errors;
}

describe('docs code samples (DOC-01)', () => {
  const all = samples();
  const modules = new Map<string, string>();
  const byFile = new Map<string, Sample>();
  for (const sample of all) {
    const module = asModule(sample);
    if (module === null) continue;
    const file = join(ROOT, `sample-${sample.index}.tsx`);
    modules.set(file, module);
    byFile.set(file, sample);
  }
  const errors = compile(modules);

  it('finds the samples', () => {
    expect(all.length).toBeGreaterThan(20);
    expect(modules.size).toBeGreaterThan(15);
  });

  it.each([...byFile.entries()].map(([file, sample]) => [`#${sample.index} ${sample.code.split('\n')[0].slice(0, 50)}`, file] as const))(
    '%s compiles',
    (_, file) => {
      expect(errors.get(file) ?? []).toEqual([]);
    }
  );
});

describe('README code samples (DOC-01)', () => {
  const modules = new Map<string, string>();
  const labels = new Map<string, string>();
  for (const readme of READMES) {
    for (const sample of readmeSamples(readme)) {
      const module = asModule(sample);
      if (module === null) continue;
      const file = join(ROOT, `${readme.replace(/[/.]/g, '_')}-${sample.index}.tsx`);
      modules.set(file, module);
      labels.set(file, `${readme} #${sample.index} ${sample.code.split('\n')[0].slice(0, 40)}`);
    }
  }
  const errors = compile(modules);

  it.each([...labels.entries()].map(([file, label]) => [label, file] as const))('%s compiles', (_, file) => {
    expect(errors.get(file) ?? []).toEqual([]);
  });
});
