// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { exportFormToPDF } from './pdfExport';

/**
 * The `font` option of the PDF export (BLD-19).
 *
 * jsPDF parses a font when it is added, and no font for other scripts can be
 * shipped with the tests, so each document is wrapped: font registration is
 * recorded rather than performed, and what is drawn, and with which font, is
 * captured. Drawing itself is jsPDF's.
 */

const calls = { registered: [] as unknown[][], families: [] as string[], drawn: [] as string[], visual: [] as string[] };

vi.mock('jspdf', async (importOriginal) => {
  const actual = await importOriginal<typeof import('jspdf')>();
  type Doc = Record<string, (...args: unknown[]) => unknown>;
  const Real = actual.default as unknown as new (...args: unknown[]) => Doc;
  // What jsPDF writes, after its own processing — bidi reordering included.
  // jsPDF subscribes listeners last-registered-first, so this one, put at
  // the front, runs after the rest.
  const flatten = (text: unknown): string[] =>
    Array.isArray(text) ? text.flatMap((line) => (Array.isArray(line) ? [String(line[0])] : flatten(line))) : [String(text)];
  (actual.jsPDF.API as unknown as { events: unknown[] }).events.unshift([
    'postProcessText',
    (payload: { text: unknown }) => calls.visual.push(...flatten(payload.text)),
  ]);
  function Wrapped(...args: unknown[]) {
    const doc = new Real(...args);
    const added = new Set<unknown>();
    doc.addFileToVFS = () => doc;
    doc.addFont = (file, family, style) => {
      calls.registered.push([file, family, style]);
      added.add(family);
      return '';
    };
    const setFont = doc.setFont;
    doc.setFont = (family, ...rest) => {
      calls.families.push(family as string);
      return added.has(family) ? doc : setFont.call(doc, family, ...rest);
    };
    const text = doc.text;
    doc.text = (value, ...rest) => {
      calls.drawn.push(...([] as string[]).concat(value as string | string[]));
      return text.call(doc, value, ...rest);
    };
    return doc;
  }
  return { ...actual, default: Wrapped, jsPDF: Wrapped };
});

beforeAll(() => registerAllComponents());
beforeEach(() => {
  calls.registered.length = 0;
  calls.families.length = 0;
  calls.drawn.length = 0;
  calls.visual.length = 0;
});

const schema = (label: string, extra: Partial<FormSchema> = {}): FormSchema => ({
  id: 'pdf-font',
  version: '1.0.0',
  fields: [{ id: 'a', name: 'a', type: 'text', props: { label } }],
  ...extra,
});

describe('the font option (BLD-19)', () => {
  it('draws every line with the font it is given, text as written', () => {
    // Without a font these printed as "????".
    exportFormToPDF(schema('नाम Σ ≤ 5', { title: 'आवेदन' }), { font: { family: 'NotoSans', normal: 'AAAA' } });

    expect(calls.registered).toEqual([
      ['NotoSans-normal.ttf', 'NotoSans', 'normal'],
      ['NotoSans-normal.ttf', 'NotoSans', 'bold'],
    ]);
    expect(new Set(calls.families)).toEqual(new Set(['NotoSans']));
    expect(calls.drawn).toEqual(expect.arrayContaining(['आवेदन', 'नाम Σ ≤ 5']));
  });

  it('registers a bold weight when there is one', () => {
    exportFormToPDF(schema('Name'), { font: { family: 'Noto', normal: 'AAAA', bold: 'BBBB' } });
    expect(calls.registered).toContainEqual(['Noto-bold.ttf', 'Noto', 'bold']);
  });

  it('leaves the next export without a font to Helvetica', () => {
    exportFormToPDF(schema('Σ'), { font: { family: 'NotoSans', normal: 'AAAA' } });
    calls.families.length = 0;
    calls.drawn.length = 0;

    exportFormToPDF(schema('Σ'));
    expect(new Set(calls.families)).toEqual(new Set(['helvetica']));
    expect(calls.drawn).toContain('Sum');
  });
});

describe('right-to-left text (BLD-19)', () => {
  const font = { family: 'NotoSansHebrew', normal: 'AAAA' };

  it('writes Hebrew in reading order, numbers and all', () => {
    // jsPDF took text to be in visual order already, so "שם מלא 123"
    // printed backwards: "321 אלמ םש" read from the right.
    exportFormToPDF(schema('שם מלא 123', { settings: { direction: 'rtl' } }), { font });
    expect(calls.visual).toContain('123 אלמ םש');
  });

  it('keeps brackets facing their text', () => {
    exportFormToPDF(schema('טלפון (נייד)', { settings: { direction: 'rtl' } }), { font });
    expect(calls.visual).toContain('(דיינ) ןופלט');
  });

  it('orders a Hebrew label in a left-to-right form too', () => {
    exportFormToPDF(schema('Name שם'), { font });
    expect(calls.visual).toContain('Name םש');
  });
});

describe('the font in the filled report', () => {
  it('draws every piece of text with it, as written: the document’s header and footer, table headers, units and cells, and approvals', () => {
    const report: FormSchema = {
      id: 'pdf-font-report',
      version: '1.0.0',
      settings: {},
      document: { number: 'ΕΛ-7', revision: 'Β', issued: '2026-11-10', header: 'Εργαστήριο ☒', footer: 'Επιφάνεια σε m²' },
      fields: [
        {
          id: 't', name: 't', type: 'table',
          props: {
            label: 'Μετρήσεις',
            columns: [
              { id: 'area', header: 'Εμβαδόν', type: 'number', unit: 'm²', decimals: 2 },
              { id: 'ok', header: 'Έλεγχος', type: 'text' },
              { id: 'twice', header: 'Διπλό', kind: 'computed', expression: 'area * 2', decimals: 2, total: 'sum' },
            ],
            columnGroups: [[{ header: 'Μέτρηση', span: 2 }, { header: 'Αποτέλεσμα', rowSpan: 2 }]],
            totalLabel: 'Σύνολο',
          },
        },
        { id: 'm', name: 'm', type: 'matrix', props: { label: 'Πίνακας', rows: ['Γραμμή α'], columns: ['Στήλη ☒'] } },
        { id: 'sig', name: 'sig', type: 'signature', props: { label: 'Ελέγχθηκε από' } },
      ],
    };
    exportFormToPDF(report, {
      font: { family: 'NotoSans', normal: 'AAAA' },
      values: { t: [{ area: 1.5, ok: '☒ ναι', twice: 3 }], m: { 'Γραμμή α': 'Στήλη ☒' } },
      approvals: { sig: 'Εγκρίθηκε από Ά. Ράο, 10 Νοε 2026' },
    });

    expect(new Set(calls.families)).toEqual(new Set(['NotoSans']));
    expect(calls.drawn).toEqual(
      expect.arrayContaining([
        // ☒ is drawn as a shape: two spaces hold its place in the text.
        'Εργαστήριο   ', 'No. ΕΛ-7  ·  Rev. Β  ·  Issued 2026-11-10', 'Επιφάνεια σε m²',
        'Μετρήσεις', 'Μέτρηση', 'Αποτέλεσμα', 'Εμβαδόν (m²)', 'Έλεγχος',
        '1.50', '   ναι', '3.00', 'Σύνολο',
        'Γραμμή α', 'Στήλη   ',
        'Ελέγχθηκε από', 'Εγκρίθηκε από Ά. Ράο, 10 Νοε 2026',
      ]),
    );
    // Nothing fell back to Helvetica's stand-ins.
    expect(calls.drawn.join(' ')).not.toMatch(/\?|m2/);
  });
});

describe('☐ ☒ ✓ with a font of the integrator’s', () => {
  it('are drawn as shapes, never left to the font, and the rest of the text is drawn with it as written', () => {
    const doc = exportFormToPDF(
      { id: 'pdf-font-marks', version: '1.0.0', settings: {}, document: { header: 'Εργαστήριο ☐', footer: 'm² ☒' }, fields: [{ id: 'a', name: 'a', type: 'text', props: { label: 'Ελέγχθηκε ✓' } }] },
      { font: { family: 'NotoSans', normal: 'AAAA' } },
    ) as unknown as { internal: { pages: string[][] } };
    expect(new Set(calls.families)).toEqual(new Set(['NotoSans']));
    // What reaches the font: the text as written, two spaces where each mark was.
    expect(calls.drawn).toEqual(expect.arrayContaining(['Εργαστήριο   ', 'm²   ', 'Ελέγχθηκε   ']));
    expect(calls.drawn.join('')).not.toMatch(/[☐☒✓]/u);
    const stream = doc.internal.pages[1].join('\n');
    // ☐ and ☒ each a box, ☒'s two diagonals and ✓'s two strokes.
    expect(stream.match(/ re\nS/gu)).toHaveLength(2);
    expect(stream.match(/ m\n[-\d.]+ [-\d.]+ l\nS/gu)?.length).toBeGreaterThanOrEqual(4);
  });
});
