import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The API report shows what a consumer compiles against (F-26).
 *
 * `scripts/api-report.mjs` compiled the declarations without `strict`, so
 * `string | null` printed as `string`: the reviewed report said
 * `selectedFieldId: string` and a change from nullable to not, or back, never
 * showed as a change. CI's `api:report` regenerates the report and fails on
 * any difference, so these lines hold only while the script compiles as a
 * strict consumer does.
 */

const report = readFileSync(join(__dirname, '..', 'api-report.md'), 'utf8');

describe('api-report.md', () => {
  it('keeps the nulls and undefineds in a signature', () => {
    expect(report).toMatch(/selectedFieldId: string \| null;/);
    expect(report).toMatch(/BuilderLicenseProps: \{ children\?: react\.ReactNode; licenseKey\?: string \| undefined \}/);
  });
});
