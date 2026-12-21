import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * What the forms packages publish speaks to their users (sdk need 29): no
 * hosted product's need numbers or plan row IDs in a README, a doc or a
 * changeset. Feature IDs stay where they help, in test names and code
 * comments.
 */

const SDK = join(__dirname, '..', '..', '..', '..');
const PACKAGES = ['core', 'components', 'builder', 'themes', 'expressions', 'sanitize-dompurify'];
const FORMS = /'@kraftwizard\/(forms-[a-z]+|expressions|sanitize-dompurify)'/;
const INTERNAL = /SaaS needs?\b|\bsdk needs? \d+|\b(?:FORM|SAFE|MAP)-\d+\b|\bour SaaS\b/i;

const markdownIn = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== 'src'
          ? markdownIn(join(dir, entry.name))
          : entry.name.endsWith('.md')
            ? [join(dir, entry.name)]
            : []
      )
    : [];

const files = [
  ...PACKAGES.flatMap((name) => markdownIn(join(SDK, 'packages', name))),
  // Changesets become the forms packages' changelogs.
  ...readdirSync(join(SDK, '.changeset'))
    .filter((name) => name.endsWith('.md'))
    .map((name) => join(SDK, '.changeset', name))
    .filter((file) => FORMS.test(readFileSync(file, 'utf8').split('---')[1] ?? '')),
];

describe('the forms packages’ public files', () => {
  it('are found', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(files.map((file) => [file.slice(SDK.length + 1), file] as const))('%s names no internal need or row', (_, file) => {
    const lines = readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => INTERNAL.test(line));
    expect(lines).toEqual([]);
  });
});
