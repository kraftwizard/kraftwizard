import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import DOMPurify from 'dompurify';

/**
 * No DOMPurify with a known advisory, published or installed (REL-05).
 *
 * The range was `^3.0.0`, so a consumer's tree could keep any 3.x up to
 * 3.4.15 — inside GHSA-p98j-92pf-mc4p and GHSA-6688-9rhm-gjv2 — under the
 * package whose whole job is sanitising. 3.5.0 is the first release outside
 * GHSA-qm7q-q8h9-jg8q and GHSA-hrxw-jjj6-2g2j (SAFE_FOR_TEMPLATES bypasses).
 */

const FIRST_FIXED = '3.5.0';

const parts = (version: string) => version.split('.').map(Number);
const atLeast = (version: string, floor: string) => {
  const [a, b] = [parts(version), parts(floor)];
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
};

describe('DOMPurify', () => {
  it('is published with a range that starts at a fixed release', () => {
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const range: string = manifest.dependencies.dompurify;
    const floor = /^\^(\d+\.\d+\.\d+)$/.exec(range)?.[1];
    expect(floor, `expected a caret range, got "${range}"`).toBeDefined();
    expect(atLeast(floor!, FIRST_FIXED), `"${range}" admits releases before ${FIRST_FIXED}`).toBe(true);
  });

  it('is installed at a fixed release', () => {
    expect(atLeast(DOMPurify.version, FIRST_FIXED), `installed ${DOMPurify.version}`).toBe(true);
  });
});
