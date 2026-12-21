// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as api from './index';
import * as server from './server';

/**
 * What the package publishes is what it means to keep (F-27).
 *
 * `BuilderState` published the store's internals — its undo `history`, the
 * `clipboard`, `cancelDraftSave` and the legacy index-based `moveField` —
 * and the main entry exported `cn`, a class-name helper. Types its exports
 * name (`ToolbarProps`, `UseBuilderStore`, `VerifyLicenseOptions`,
 * `LicenseProduct`) could not be imported. And `useBuilderStore.getState()`
 * acted on a store no `<FormBuilder>` uses.
 */

const report = readFileSync(join(__dirname, '..', 'api-report.md'), 'utf8');

/** One entry point's section of the report: its export names and signatures. */
function entry(specifier: string) {
  const start = report.indexOf(`## \`${specifier}\``);
  const end = report.indexOf('\n## ', start + 1);
  const text = report.slice(start, end < 0 ? undefined : end);
  const names = new Set([...text.matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]));
  const signatures = new Map([...text.matchAll(/^(\w+): (.*)$/gm)].map((m) => [m[1], m[2]]));
  return { names, signatures };
}

/** Names from React, core and the platform, which the package does not own. */
const ELSEWHERE = new Set([
  'ConditionalRule', 'FieldDefinition', 'FieldTypeDescriptor', 'FormSchema', 'ValidationRule',
  'ComponentType', 'Provider', 'ReactNode', 'Element', 'JSX', 'Record', 'Partial', 'Pick', 'Promise', 'StoreApi', 'HTMLElement',
  'Messages',
]);

describe('the published API', () => {
  it('keeps the store’s internals out of BuilderState', () => {
    const state = entry('@kraftwizard/forms-builder').signatures.get('BuilderState')!;
    const members = new Set([...state.matchAll(/[{;] (\w+)\??:/g)].map((m) => m[1]));
    for (const internal of ['history', 'historyIndex', 'clipboard', 'cancelDraftSave', 'moveField']) {
      expect(members.has(internal), internal).toBe(false);
    }
    expect(members.has('moveFieldTo')).toBe(true);
  });

  it('exports no class-name helper, and every type its exports name', () => {
    expect('cn' in api).toBe(false);
    for (const specifier of ['@kraftwizard/forms-builder', '@kraftwizard/forms-builder/server']) {
      const { names, signatures } = entry(specifier);
      const named = new Set([...signatures.values()].flatMap((sig) => [...sig.matchAll(/\b([A-Z][A-Za-z0-9]+)\b/g)].map((m) => m[1])));
      const missing = [...named].filter((name) => !names.has(name) && !ELSEWHERE.has(name));
      expect(missing, specifier).toEqual([]);
    }
    expect(Object.keys(server)).toContain('verifyLicense');
  });

  it('gives useBuilderStore no store of its own to act on', () => {
    const hook = api.useBuilderStore as unknown as Record<string, unknown>;
    expect(hook.getState).toBeUndefined();
    expect(hook.setState).toBeUndefined();
    expect(hook.subscribe).toBeUndefined();
  });
});
