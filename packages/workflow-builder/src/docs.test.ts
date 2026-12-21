/**
 * Every TypeScript sample in the workflow packages' docs compiles (DOC-01),
 * as the forms docs' samples do. A sample is compiled as a reader would paste
 * it, against the packages' sources, with the names it leaves to the reader's
 * own code (a stored definition, a credentials adapter…) declared below.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';

const SDK = resolve(import.meta.dirname, '../../..');
const DOCS = [
  'packages/workflow-core/README.md',
  'packages/workflow-builder/README.md',
  ...['packages/workflow-core/docs', 'packages/workflow-builder/docs'].flatMap((dir) =>
    existsSync(join(SDK, dir)) ? readdirSync(join(SDK, dir)).filter((f) => f.endsWith('.md')).map((f) => `${dir}/${f}`) : []
  ),
].filter((f) => existsSync(join(SDK, f)));

const PREAMBLE = `
import type { CredentialsAdapter, StorageAdapter, WorkflowDefinition, RunRecord } from '@kraftwizard/workflow-core';
import type { MailTransport } from '@kraftwizard/workflow-core/steps';
import type { createRuntime } from '@kraftwizard/workflow-core';
declare global {
  const stored: unknown;
  const definition: WorkflowDefinition;
  const credentials: CredentialsAdapter;
  const storage: StorageAdapter;
  const runtime: ReturnType<typeof createRuntime>;
  const mail: MailTransport;
  const billing: { create(o: { customer: string; amount: number; idempotencyKey: string }): Promise<{ id: string }> };
  const request: Request;
  const MyStorage: new (clock: unknown) => StorageAdapter;
  const licenseKey: string;
  const record: RunRecord;
  const api: { saveDraft(d: WorkflowDefinition, base: string | number | null, force: boolean): Promise<{ revision: number }>; publish(d: WorkflowDefinition, note: string): Promise<{ version: number; revision: number }>; versions(): Promise<any[]>; runs(q: unknown): Promise<{ runs: RunRecord[]; next: string | null }>; testRun(r: unknown): Promise<RunRecord> };
}
export {};
`;

/** The parts of Express, Fastify and Nodemailer the samples use; none of them is a dependency. */
const FRAMEWORKS = `
declare module 'express' {
  type Handler = (req: any, res: any, next: any) => unknown;
  function express(): { post(path: string, ...handlers: Handler[]): void };
  namespace express {
    interface Request { method: string; headers: Record<string, string | string[] | undefined>; params: Record<string, string>; body?: unknown }
    function raw(options?: { type?: string }): Handler;
  }
  export default express;
}
declare module 'fastify' {
  export interface FastifyRequest<T extends { Params?: unknown } = {}> { method: string; headers: Record<string, string | string[] | undefined>; params: T['Params']; body?: unknown }
  export default function Fastify(): {
    addContentTypeParser(type: string, options: { parseAs: 'string' }, parse: (req: FastifyRequest, body: string, done: (err: Error | null, body?: unknown) => void) => void): void;
    post(path: string, handler: (req: any, reply: any) => unknown): void;
  };
}
declare module 'nodemailer' {
  type Address = string | { name: string; address: string };
  const nodemailer: { createTransport(options: unknown): { sendMail(message: Record<string, unknown>): Promise<{ messageId: string; accepted: Address[]; rejected: Address[] }> } };
  export default nodemailer;
}
`;

const samples = (file: string) =>
  [...readFileSync(join(SDK, file), 'utf8').matchAll(/```(tsx|ts)\n([\s\S]*?)```/g)].map((m, i) => ({ lang: m[1], code: m[2], index: i + 1 }));

function compile(files: Map<string, string>): string[] {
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
      // `./steps` is the steps-external folder; without this it falls back to a possibly stale dist.
      '@kraftwizard/workflow-core/steps': ['packages/workflow-core/src/steps-external'],
      '@kraftwizard/workflow-core/*': ['packages/workflow-core/src/*'],
      '@kraftwizard/workflow-builder': ['packages/workflow-builder/src'],
      '@kraftwizard/workflow-builder/*': ['packages/workflow-builder/src/*'],
    },
  };
  const host = ts.createCompilerHost(options);
  const read = host.readFile.bind(host);
  host.readFile = (f) => files.get(f) ?? read(f);
  host.fileExists = ((exists) => (f: string) => files.has(f) || exists(f))(host.fileExists.bind(host));
  const program = ts.createProgram([...files.keys()], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file && files.has(d.file.fileName))
    .map((d) => `${d.file!.fileName.replace(SDK, '')}:${d.file!.getLineAndCharacterOfPosition(d.start ?? 0).line + 1} ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`);
}

describe('docs samples (DOC-01)', () => {
  it('finds the docs', () => {
    expect(DOCS).toContain('packages/workflow-core/README.md');
  });

  it('compile against the packages', () => {
    const dir = join(SDK, 'packages/workflow-builder/__docs_samples__');
    const files = new Map<string, string>([[join(dir, 'preamble.d.ts'), PREAMBLE], [join(dir, 'css.d.ts'), "declare module '*.css';"], [join(dir, 'frameworks.d.ts'), FRAMEWORKS]]);
    for (const doc of DOCS) {
      for (const s of samples(doc)) {
        // Samples run at the top level of an ES module, so `await` is allowed; make each one a module.
        files.set(join(dir, `${doc.replace(/[/.]/g, '_')}_${s.index}.${s.lang}`), `${s.code}\nexport {};\n`);
      }
    }
    expect(compile(files)).toEqual([]);
    // A whole program type-checked against the packages' sources: over a minute on a busy machine.
  }, 300_000);
});
