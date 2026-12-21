import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * What the forms packages need, as they declare it and as the docs say
 * (wave 3): subpath entries need a resolution that reads `exports`, which
 * nothing said, and each package's Node.js range is the one documented.
 */

const SDK = join(__dirname, '..', '..', '..', '..');
const PACKAGES = ['core', 'components', 'builder', 'themes', 'expressions', 'sanitize-dompurify'];
const read = (path: string) => readFileSync(join(SDK, path), 'utf8');

describe('the forms packages’ requirements', () => {
  it('need the Node.js the README names, every one', () => {
    const readme = read('README.md');
    expect(readme).toMatch(/Node\.js 22 or later/);
    for (const name of PACKAGES) {
      const manifest = JSON.parse(read(`packages/${name}/package.json`)) as { engines?: { node?: string } };
      expect(manifest.engines?.node, name).toBe('>=22');
    }
  });

  it('say which TypeScript resolutions find the subpath entries, the ones the declarations are checked under', () => {
    const readme = read('README.md');
    for (const resolution of ['"bundler"', '"node16"', '"nodenext"']) expect(readme).toContain(resolution);
    const check = read('scripts/types-check.mjs');
    expect(check).toMatch(/bundler/);
    expect(check).toMatch(/node16/);
  });
});
