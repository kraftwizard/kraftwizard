/**
 * Every place that says how many built-in steps there are says the number the
 * registry has: the READMEs, docs and specs said 30 and a JSDoc said 28 while
 * `BUILT_IN_STEPS` had 31.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { BUILT_IN_STEPS } from './manifests';

const SDK = resolve(import.meta.dirname, '../../../..');
const ROOTS = ['packages/workflow-core', 'packages/workflow-builder', 'examples', '.changeset'];
const SKIP = new Set(['node_modules', 'dist', '.next', '.build', 'CHANGELOG.md']);
/** "31 built-in steps", "the 28 built-ins", "30 built-in step manifests". */
const COUNT = /\b(\d+)\s+built-in(?:s\b|\s+steps?\b|\s+step\s+(?:manifests|types)\b)/gi;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    if (/\.test\.tsx?$/.test(name)) return [];
    return /\.(md|ts|tsx|mjs)$/.test(name) && !(dir.endsWith('.changeset') && !name.startsWith('workflow-')) ? [path] : [];
  });
}

describe('the number of built-in steps', () => {
  it('matches BUILT_IN_STEPS wherever the packages, examples and changesets state it', () => {
    const found: string[] = [];
    const wrong: string[] = [];
    for (const root of ROOTS) {
      for (const file of files(join(SDK, root))) {
        for (const m of readFileSync(file, 'utf8').matchAll(COUNT)) {
          const at = `${relative(SDK, file)}: "${m[0]}"`;
          found.push(at);
          if (Number(m[1]) !== BUILT_IN_STEPS.length) wrong.push(at);
        }
      }
    }
    expect(wrong).toEqual([]);
    // The check sees the counts it's meant to: the README and the steps spec state one.
    expect(found.some((f) => f.startsWith('packages/workflow-core/README.md'))).toBe(true);
    expect(found.some((f) => f.startsWith('packages/workflow-core/spec/steps.md'))).toBe(true);
  });
});
