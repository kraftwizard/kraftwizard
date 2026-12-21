import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The worksheet editors' English lives in `worksheet.ts`, out of the
 * designer's entry, and reaches only code that reads it through
 * `useWorksheetT`: `t('col.kind')` anywhere else would print the key.
 */

const root = join(__dirname, '..');
const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });

const catalogue = readFileSync(join(__dirname, 'worksheet.ts'), 'utf8');
const keys = [...catalogue.matchAll(/^ {2}"([\w.]+)":/gm)].map((m) => m[1]);

describe('the worksheet strings', () => {
  it('are read only by the code that imports them', () => {
    expect(keys.length).toBeGreaterThan(0);
    const strays = sources(root)
      .filter((file) => !/\/(worksheet|es)\.ts$/.test(file))
      .filter((file) => !readFileSync(file, 'utf8').includes('useWorksheetT'))
      .filter((file) => keys.some((key) => readFileSync(file, 'utf8').includes(`'${key}'`)));
    expect(strays).toEqual([]);
  });

  it('are not imported by the designer’s entry', () => {
    const entry = ['FormBuilder.tsx', 'components/PropertiesPanel.tsx', 'components/Toolbar.tsx', 'i18n/index.ts'];
    for (const file of entry) expect(readFileSync(join(root, file), 'utf8'), file).not.toMatch(/from '.*\/worksheet'/);
  });
});
