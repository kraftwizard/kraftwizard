// @vitest-environment jsdom
/**
 * Exporting a PDF in a test writes nothing into the package: jsPDF's Node
 * build saves into the working directory, so tests that pressed Export PDF
 * left `f-<timestamp>.pdf` files beside package.json. The test setup sends
 * them to a temporary folder, removed after each test file.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { downloadFormAsPDF } from './pdfExport';

registerAllComponents();
const PACKAGE = resolve(import.meta.dirname, '../..');

describe('a PDF exported in a test', () => {
  it('lands outside the package', () => {
    downloadFormAsPDF({ id: 'kwf-pdf-files-check', version: '1.0.0', fields: [{ id: 'a', name: 'a', type: 'text', props: { label: 'Name' } }] });
    // Regression: it was written into the working directory, the package.
    expect(readdirSync(PACKAGE).filter((f) => f.startsWith('kwf-pdf-files-check'))).toEqual([]);
    expect(readdirSync(process.cwd()).filter((f) => f.startsWith('kwf-pdf-files-check'))).toEqual([]);
  });
});
