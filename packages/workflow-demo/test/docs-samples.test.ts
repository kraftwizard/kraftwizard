import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { validate } from '@kraftwizard/workflow-core';
import { CUSTOM_STEP_CODE, nodeCode, QUICK_START } from '../src/data/home';
import { RECIPES } from '../src/data/recipes';
import { orbitRegistry } from '../src/data/workflows';

/**
 * Every code sample on the site compiles against the packages' published
 * types, as a reader would paste it: the docs page's samples, the examples'
 * code, the home page's quick start, custom step and "Run it in Node". The
 * Forms site has the same check (components/src/test/docsSamples.test.ts):
 * a sample is a string, so nothing else would notice it teaching an option
 * the runtime doesn't have. The packages resolve through node_modules to
 * their built declarations (so build first, as CI does).
 *
 * A sample is a whole module and imports what it uses; what a host's own
 * code would provide — its pool, its mail transport, its database — is
 * declared below, and `@/server/automations` is the host's module that
 * exports its runtime. JSON samples must parse, and a definition among them
 * must validate.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const SITE = join(HERE, '..');
const DOCS = join(SITE, 'src/app/docs/sections.tsx');
/** Where the samples are compiled from, so `@kraftwizard/*` resolves as in an app. */
const ROOT = join(SITE, '__docs_samples__');

interface Sample {
  label: string;
  lang: string;
  code: string;
}

/** The code blocks on the docs page, in order. */
function docsSamples(): Sample[] {
  const source = readFileSync(DOCS, 'utf8');
  const found: Sample[] = [];
  const pattern = /<CodeBlock([^>]*?)code=\{`((?:\\`|[^`])*)`\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    const lang = /lang="([a-z]+)"/.exec(match[1])?.[1] ?? 'tsx';
    const label = /label="([^"]+)"/.exec(match[1])?.[1] ?? '';
    const code = match[2].replace(/\\`/g, '`').replace(/\\\$\{/g, '${').replace(/\\\\/g, '\\');
    found.push({ label: `docs #${found.length + 1} ${label}`, lang, code: code.trim() });
  }
  return found;
}

const ALL: Sample[] = [
  ...docsSamples(),
  ...RECIPES.flatMap((r) => r.code.map((c) => ({ label: `examples ${r.id} ${c.label}`, lang: c.lang, code: c.code }))),
  ...QUICK_START.flatMap((t) => t.blocks.map((b) => ({ label: `home quick start ${t.id} ${b.label}`, lang: b.lang, code: b.code }))),
  { label: 'home custom step', lang: 'tsx', code: CUSTOM_STEP_CODE },
  { label: 'home run it in Node', lang: 'tsx', code: nodeCode('wf_lead_routing') },
];

/** What a host's own code provides, which the samples use without defining. */
const PREAMBLE = `
import type { Clock, CredentialsAdapter, QueueAdapter, StorageAdapter, WorkflowDefinition } from '@kraftwizard/workflow-core';
import type { MailTransport } from '@kraftwizard/workflow-core/steps';
import type { Pool } from 'pg';
declare global {
  const pool: Pool;
  const credentials: CredentialsAdapter;
  const mail: MailTransport;
  const definition: WorkflowDefinition;
  const submission: Record<string, unknown>;
  const account: { id: string; plan: string; isAdmin: boolean };
  const user: { id: string; email: string };
  const licenseKey: string;
  const db: { automations: { find(tenantId: string, id: string): Promise<{ definition: WorkflowDefinition; revision: number }> } };
  const mailer: { send(message: { to: string; subject: string; approve?: string; reject?: string; deadline?: string }): Promise<void> };
  function saveAutomation(id: string, definition: WorkflowDefinition, baseRevision: string | number | null): Promise<{ revision: number }>;
  function ourStorage(clock: Clock): StorageAdapter;
  function ourQueue(clock: Clock): QueueAdapter;
}
export {};
`;

/** The host's module that creates its runtime, which the samples import from. */
const HOST_MODULES: Record<string, string> = {
  'server/automations.ts': `import type { Runtime } from '@kraftwizard/workflow-core';\nexport declare const runtime: Runtime;\n`,
};

/** The one stylesheet the editor ships, declared so that importing another is an error. */
const STYLESHEETS = `declare module '@kraftwizard/workflow-builder/styles.css';\n`;

function compile(modules: Map<string, string>): Map<string, string[]> {
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    noUncheckedSideEffectImports: true,
    skipLibCheck: true,
    noEmit: true,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    types: ['node'],
    baseUrl: ROOT,
    paths: { '@/*': ['./*'] },
  };
  const files = new Map(modules);
  files.set(join(ROOT, 'preamble.d.ts'), PREAMBLE);
  files.set(join(ROOT, 'stylesheets.d.ts'), STYLESHEETS);
  for (const [path, source] of Object.entries(HOST_MODULES)) files.set(join(ROOT, path), source);
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile, getSourceFile, directoryExists } = host;
  const dirs = new Set([...files.keys()].map((file) => dirname(file)));
  host.fileExists = (file) => files.has(file) || fileExists.call(host, file);
  host.directoryExists = (dir) => dirs.has(dir) || (directoryExists?.call(host, dir) ?? true);
  host.readFile = (file) => files.get(file) ?? readFile.call(host, file);
  host.getSourceFile = (file, language, onError) =>
    files.has(file) ? ts.createSourceFile(file, files.get(file)!, language, true) : getSourceFile.call(host, file, language, onError);
  const program = ts.createProgram([...files.keys()], options, host);
  const errors = new Map<string, string[]>();
  for (const diagnostic of ts.getPreEmitDiagnostics(program)) {
    const file = diagnostic.file?.fileName ?? '';
    if (!modules.has(file)) continue;
    const list = errors.get(file) ?? [];
    const line = diagnostic.file && diagnostic.start !== undefined ? diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start).line + 1 : 0;
    list.push(`line ${line}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}`);
    errors.set(file, list);
  }
  return errors;
}

const code = ALL.filter((s) => s.lang === 'tsx' || s.lang === 'ts');
const json = ALL.filter((s) => s.lang === 'json');

describe('code samples', () => {
  const modules = new Map<string, string>();
  const byFile = new Map<string, Sample>();
  code.forEach((sample, i) => {
    const file = join(ROOT, `sample-${i + 1}.tsx`);
    modules.set(file, sample.code);
    byFile.set(file, sample);
  });
  const errors = compile(modules);

  it('finds the samples on every page', () => {
    expect(docsSamples().length).toBeGreaterThan(20);
    expect(code.length).toBeGreaterThan(25);
  });

  it('import what they use: a sample is a whole module', () => {
    for (const sample of code) expect(sample.code, sample.label).toMatch(/^(import|export)\s|\n(import|export)\s|^'use client';/);
  });

  it.each([...byFile.entries()].map(([file, sample]) => [sample.label, file] as const))('%s compiles', (_, file) => {
    expect(errors.get(file) ?? []).toEqual([]);
  });
});

describe('JSON samples', () => {
  it.each(json.map((s) => [s.label, s] as const))('%s parses, and a definition validates', (_, sample) => {
    const value = JSON.parse(sample.code) as { nodes?: unknown };
    if (Array.isArray(value.nodes)) expect(validate(value, { registry: orbitRegistry() }).issues.filter((i) => i.level === 'error')).toEqual([]);
  });
});
