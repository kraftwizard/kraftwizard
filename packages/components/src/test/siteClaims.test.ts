import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * What the Forms site offers and claims (F-33). The pricing page sold a
 * Forms + Workflow Suite before the Workflow licence is on sale, and the home
 * page compared us with FormEngine, prices and capabilities, with nothing to
 * source it. Both stay off until they can stand: the Suite at Phase C, the
 * comparison once DOC-10 sources each line.
 */

const page = (path: string) => readFileSync(resolve(__dirname, '../../../demo/src/app', path), 'utf8');

describe('the Forms site’s offers and claims (F-33)', () => {
  it('sells no Suite while the Workflow licence is not on sale', () => {
    for (const path of ['pricing/page.tsx', 'page.tsx']) {
      expect(page(path), path).not.toMatch(/\bSuite\b|20% off/);
    }
  });

  it('makes no comparison with another product it cannot source', () => {
    for (const path of ['page.tsx', 'pricing/page.tsx', 'docs/sections.tsx']) {
      expect(page(path), path).not.toMatch(/FormEngine/i);
    }
  });
});
