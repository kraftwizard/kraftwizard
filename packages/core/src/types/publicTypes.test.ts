import { describe, it, expect } from 'vitest';
import { resolve } from 'node:path';
import ts from 'typescript';

/**
 * The published types say what the runtime does (CORE-39).
 *
 * They declared settings nothing read (`layout`, `labelPosition`,
 * `labelWidth`, `debug`), a `handlers.onAction` nothing called, a
 * `ValidatorFunction` that `registerValidator` did not take, and a
 * `ValidationType` without `phone`, `minDate` or `maxDate`. Code written to
 * them compiled and did nothing, or failed to compile while it would work.
 * Each case is a snippet compiled against the sources.
 */

const INDEX = resolve(__dirname, '../index').replace(/\\/g, '/');

function errorsIn(code: string): string[] {
  const file = resolve(__dirname, '__public_types_sample__.tsx');
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    skipLibCheck: true,
    noEmit: true,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
  };
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists, readFile } = host;
  host.fileExists = (name) => name === file || fileExists.call(host, name);
  host.readFile = (name) => (name === file ? code : readFile.call(host, name));
  host.getSourceFile = (name, language, onError) =>
    name === file ? ts.createSourceFile(name, code, language, true) : getSourceFile.call(host, name, language, onError);
  const program = ts.createProgram([file], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .filter((diagnostic) => diagnostic.file?.fileName === file)
    .map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
}

// Each case compiles a program, which takes seconds on a busy machine.
describe('the public types (CORE-39)', { timeout: 30_000 }, () => {
  it('describe registerValidator as it is called', () => {
    expect(
      errorsIn(`
        import { registerValidator, type ValidatorFunction } from '${INDEX}';
        const notAdmin: ValidatorFunction = (value, rule, values) =>
          value === 'admin' && !values.isAdmin ? rule.message ?? 'Reserved' : undefined;
        registerValidator('notAdmin', notAdmin);
      `)
    ).toEqual([]);
  });

  it('name every built-in rule type', () => {
    expect(
      errorsIn(`
        import type { ValidationType } from '${INDEX}';
        export const types: ValidationType[] = ['phone', 'minDate', 'maxDate'];
      `)
    ).toEqual([]);
  });

  it('offer no setting or handler that does nothing', () => {
    expect(
      errorsIn(`
        import type { FormSettings, FormEventHandlers } from '${INDEX}';
        // @ts-expect-error nothing reads it
        export const layout: FormSettings = { layout: 'horizontal' };
        // @ts-expect-error nothing reads it
        export const position: FormSettings = { labelPosition: 'left' };
        // @ts-expect-error nothing reads it
        export const width: FormSettings = { labelWidth: 120 };
        // @ts-expect-error nothing reads it
        export const debug: FormSettings = { debug: true };
        // @ts-expect-error nothing calls it
        export const handlers: FormEventHandlers = { onAction: () => {} };
      `)
    ).toEqual([]);
  });
});
