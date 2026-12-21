import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * What most sessions never open loads when it is opened (F-W3): the theme
 * editor, the template gallery and the Code panel were in the designer's
 * entry, which every page that embeds it downloads, opened or not.
 */

describe('the built designer', () => {
  it('loads the theme editor, the templates and the Code panel when first opened', () => {
    const entry = join(__dirname, '..', 'dist', 'index.js');
    if (!existsSync(entry)) throw new Error('dist/index.js is missing — build @kraftwizard/forms-builder first');
    const code = readFileSync(entry, 'utf8');
    for (const panel of ['ThemeEditor', 'TemplateGallery', 'CodePanel']) {
      expect(code, panel).toMatch(new RegExp(`import\\("\\./${panel}-[\\w-]+\\.js"\\)`));
    }
  });
});
