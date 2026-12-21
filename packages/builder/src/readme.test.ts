import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The README says what the code does (F-28).
 *
 * Its props table had drifted from `FormBuilderProps`: `licenseKey` and
 * `paletteFilter` were missing, and nothing would have noticed the next
 * prop either. It told hosts to call `registerAllComponents()`, which the
 * designer does itself, and the root README did the same. The table is
 * checked against the props type as published — `FormBuilderProps` in the
 * API report, which CI regenerates from the built declarations.
 */

const root = join(__dirname, '..');
const readme = readFileSync(join(root, 'README.md'), 'utf8');
const report = readFileSync(join(root, 'api-report.md'), 'utf8');

/** A `## Heading` section of a README, up to the next one. */
const section = (text: string, heading: string) => {
  const start = text.indexOf(`\n## ${heading}\n`);
  expect(start, heading).toBeGreaterThan(-1);
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end < 0 ? undefined : end);
};

describe('the README’s props table', () => {
  it('lists every prop of FormBuilderProps, and no other', () => {
    const signature = report.match(/^FormBuilderProps: \{ (.*) \}$/m)?.[1];
    expect(signature).toBeDefined();
    // Top-level members only: what follows `; ` (or the start) at depth 0.
    const props: string[] = [];
    let depth = 0;
    for (let i = 0; i < signature!.length; i++) {
      const ch = signature![i];
      if ('({[<'.includes(ch)) depth++;
      else if (')}]'.includes(ch) || (ch === '>' && signature![i - 1] !== '=')) depth--;
      else if (depth === 0 && (i === 0 || signature!.startsWith('; ', i - 2))) {
        const name = /^(\w+)\??:/.exec(signature!.slice(i))?.[1];
        if (name) props.push(name);
      }
    }

    const table = section(readme, 'Usage');
    const documented = [...table.matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1]);
    expect([...documented].sort()).toEqual([...props].sort());
  });
});

describe('the READMEs', () => {
  it('do not tell a host to register the components the designer registers itself', () => {
    expect(section(readme, 'Usage')).not.toMatch(/registerAllComponents\(\);/);
    const rootReadme = readFileSync(join(root, '..', '..', 'README.md'), 'utf8');
    expect(section(rootReadme, 'The designer')).not.toMatch(/registerAllComponents\(\);/);
  });

  it('call verifyLicense with the product it checks', () => {
    const calls = [...readme.matchAll(/verifyLicense\(([^)]*)\)/g)].map((m) => m[1]);
    expect(calls.length).toBeGreaterThan(0);
    for (const args of calls) expect(args.split(',').length, args).toBe(3);
  });

  it('say the designer keeps a draft on the user’s machine', () => {
    expect(section(readme, 'Persistence')).toMatch(/autosave to `localStorage`/);
  });
});
