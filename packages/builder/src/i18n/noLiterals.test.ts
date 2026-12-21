// @vitest-environment node
/** The lint rule that keeps the designer's text in its messages (F-10): text written straight into a component's JSX is an error. */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const sdk = resolve(import.meta.dirname, '../../../..');
type Linted = { messages: Array<{ ruleId: string | null }> };
// eslint has no types in this repository: the little used here, typed by hand.
const { ESLint } = createRequire(import.meta.url)('eslint') as {
  ESLint: new (o: { cwd: string }) => { lintText(code: string, o: { filePath: string }): Promise<Linted[]> };
};

describe('hard-coded designer text (F-10)', () => {
  it('is a lint error in the designer’s components, and a message call is not', async () => {
    const eslint = new ESLint({ cwd: sdk });
    const file = resolve(import.meta.dirname, '../components/Sample.tsx');
    const [bad] = await eslint.lintText('export const A = () => <p>Save the form</p>;\n', { filePath: file });
    expect(bad.messages.map((m) => m.ruleId)).toContain('react/jsx-no-literals');
    const [good] = await eslint.lintText("declare const t: (k: string) => string;\nexport const A = () => <p>{t('tb.save')} ×</p>;\n", { filePath: file });
    expect(good.messages.filter((m) => m.ruleId === 'react/jsx-no-literals')).toEqual([]);
  }, 60_000);
});
