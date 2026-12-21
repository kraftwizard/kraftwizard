/**
 * No code from definitions (TRU-01): neither workflow package compiles code
 * at run time. CI fails on `eval`, `new Function`, a string handed to a
 * timer, or Node's `vm` module in the source or the built bundles of
 * workflow-core and workflow-builder. Expressions go through the allowlist
 * interpreter instead; Run code runs in the ./sandbox entry's QuickJS
 * interpreter, in its own process, which compiles nothing in the host.
 *
 * The other half — the editor on a strict-CSP page without 'unsafe-eval' —
 * is `npm run smoke` (scripts/smoke-test.mjs).
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const SDK = resolve(import.meta.dirname, '../../..');
const ROOTS = ['packages/workflow-core/src', 'packages/workflow-core/dist', 'packages/workflow-builder/src', 'packages/workflow-builder/dist'];

/** What compiles code, by name. Comments are stripped first, so docs may mention them. */
const FORBIDDEN: Array<[string, RegExp]> = [
  ['eval', /(?<![\w$.])eval\s*\(/],
  ['indirect eval', /\(\s*0\s*,\s*eval\s*\)|globalThis\s*\.\s*eval\b|\[\s*['"`]eval['"`]\s*\]/],
  ['new Function', /\bnew\s+Function\s*\(|(?<![\w$.])Function\s*\(\s*['"`]/],
  ['a string timer', /\bset(?:Timeout|Interval)\s*\(\s*['"`]/],
  ['the vm module', /(?:from|import|require)\s*\(?\s*['"`](?:node:)?vm['"`]/],
];

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : files(p);
    return /\.(?:[cm]?js|tsx?)$/.test(e.name) && !/\.(test|spec)\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts') && !e.name.endsWith('.d.cts') ? [p] : [];
  });
}

/** Source without comments, strings kept, so a pattern only sees code. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

describe('no code from definitions (TRU-01)', () => {
  it('finds no eval, new Function, string timer or vm in either workflow package', () => {
    const scanned = ROOTS.flatMap((r) => files(join(SDK, r)));
    expect(scanned.length).toBeGreaterThan(100);
    const hits: string[] = [];
    for (const file of scanned) {
      const text = code(readFileSync(file, 'utf8'));
      for (const [what, re] of FORBIDDEN) if (re.test(text)) hits.push(`${relative(SDK, file)}: ${what}`);
    }
    expect(hits).toEqual([]);
  });

  it('catches each of them', () => {
    for (const bad of ['eval("1")', 'x = (0, eval)("1")', 'new Function("return 1")', 'Function("return this")()', "setTimeout('alert(1)', 1)", "import vm from 'node:vm'", "require('vm')"]) {
      expect(FORBIDDEN.some(([, re]) => re.test(code(bad))), bad).toBe(true);
    }
    for (const fine of ['vm.evalCode(src)', 'retrieval(x)', '// eval(x) in a comment', 'const evaluate = (s) => s', "'use eval' + x"]) {
      expect(FORBIDDEN.some(([, re]) => re.test(code(fine))), fine).toBe(false);
    }
  });
});
