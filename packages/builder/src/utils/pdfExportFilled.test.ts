// @vitest-environment jsdom
import { describe, it, expect, beforeAll, vi } from 'vitest';
import type { FormSchema, FieldDefinition } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { exportFormToPDF } from './pdfExport';

/**
 * The filled report: a submitted form printed as a record. A made-up
 * worksheet of the same shape as a real one, with its values as
 * `validateValues` returns them, computed cells included. The page is read
 * back from its content streams, as in pdfExport.test.ts.
 */

beforeAll(() => registerAllComponents());

const form = (fields: FieldDefinition[], extra: Partial<FormSchema> = {}): FormSchema => ({ id: 'report', version: '1.0.0', settings: {}, fields, ...extra });

function pages(schema: FormSchema, config = {}): string[] {
  const doc = exportFormToPDF(schema, config) as unknown as { internal: { pages: Array<string[] | undefined> } };
  return doc.internal.pages.slice(1).map((p) => (p ?? []).join('\n'));
}
const drawn = (stream: string) => [...stream.matchAll(/\((.*?)\)\s*Tj/g)].map((m) => m[1].replace(/\\([()\\])/g, '$1'));
const text = (schema: FormSchema, config = {}) => pages(schema, config).flatMap(drawn);

const SHEET: FieldDefinition = {
  id: 'readings', name: 'readings', type: 'table',
  props: {
    label: 'Readings',
    columns: [
      { id: 'minute', header: 'Minute', type: 'number', kind: 'readOnly' },
      { id: 'level', header: 'Level', type: 'number', unit: 'cm', decimals: 1 },
      { id: 'weight', header: 'Weight', type: 'number', kind: 'readOnly' },
      { id: 'weighted', header: 'Weighted', kind: 'computed', expression: 'level * weight', decimals: 2, total: 'sum' },
    ],
    columnGroups: [[{ header: 'Time', rowSpan: 2 }, { header: 'Measured', span: 2 }, { header: 'Result', rowSpan: 2 }]],
    fixedRows: [{ minute: 0, weight: 1 }, { minute: 10, weight: 2 }],
    totalLabel: 'Sum',
  },
};
const VALUES = { readings: [{ minute: 0, level: 30, weight: 1, weighted: 30 }, { minute: 10, level: 25.5, weight: 2, weighted: 51 }] };

describe('a table in the filled report', () => {
  it('prints its rows with the values given, computed cells to their decimals, and the totals', () => {
    const t = text(form([SHEET]), { values: VALUES });
    for (const cell of ['0', '30.0', '1', '30.00', '10', '25.5', '2', '51.00', 'Sum', '81.00']) expect(t).toContain(cell);
  });

  it('prints the headers above the columns, and each column’s unit beside its header', () => {
    const t = text(form([SHEET]), { values: VALUES });
    for (const header of ['Time', 'Measured', 'Result', 'Level (cm)', 'Weight']) expect(t).toContain(header);
    // A header that runs down over its column replaces the column's own header.
    expect(t).not.toContain('Minute');
    expect(t).not.toContain('Weighted');
  });

  it('prints its presets when nothing was entered', () => {
    const t = text(form([SHEET]));
    expect(t).toContain('10');
    expect(t.filter((s) => s === 'Sum')).toHaveLength(1);
  });

  it('prints a select’s chosen label, not its value', () => {
    const table: FieldDefinition = { id: 't', name: 't', type: 'table', props: { label: 'T', columns: [{ id: 'g', header: 'Grade', type: 'select', options: [{ value: 'a', label: 'Pass' }] }] } };
    expect(text(form([table]), { values: { t: [{ g: 'a' }] } })).toContain('Pass');
  });

  it('runs a long table across pages, with its headers again on each', () => {
    const rows = Array.from({ length: 80 }, (_, i) => ({ minute: i, level: i, weight: 1, weighted: i }));
    const long: FieldDefinition = { ...SHEET, props: { ...SHEET.props, fixedRows: undefined } };
    const out = pages(form([long]), { values: { readings: rows } });
    expect(out.length).toBeGreaterThan(1);
    for (const page of out) expect(drawn(page)).toContain('Level (cm)');
    const all = out.flatMap(drawn);
    expect(all).toContain('79.00');
    expect(all.filter((s) => s === 'Sum')).toHaveLength(1);
    expect(drawn(out.at(-1) ?? '')).toContain('Sum');
  });
});

describe('a matrix in the filled report', () => {
  const matrix: FieldDefinition = { id: 'm', name: 'm', type: 'matrix', props: { label: 'Service', rows: [{ value: 'q1', label: 'Speed' }, { value: 'q2', label: 'Care' }], columns: [{ value: 'good', label: 'Good' }, { value: 'poor', label: 'Poor' }], inputType: 'radio' } };

  it('marks each row’s answer in its column', () => {
    const out = pages(form([matrix]), { values: { m: { q1: 'good', q2: 'poor' } } });
    expect(drawn(out[0] ?? '').filter((s) => s === 'X')).toHaveLength(2);
  });

  it('prints what was typed in a matrix of text', () => {
    const typed: FieldDefinition = { ...matrix, props: { ...matrix.props, inputType: 'number' } };
    expect(text(form([typed]), { values: { m: { q1: { good: 4 }, q2: { poor: 1 } } } })).toEqual(expect.arrayContaining(['4', '1']));
  });
});

describe('a repeater in the filled report', () => {
  const repeater: FieldDefinition = { id: 'r', name: 'samples', type: 'repeater', props: { label: 'Sample' }, children: [{ id: 'code', name: 'code', type: 'text', props: { label: 'Code' } }, { id: 'mass', name: 'mass', type: 'number', props: { label: 'Mass' } }] };

  it('prints each item with its own answers', () => {
    const t = text(form([repeater]), { values: { samples: [{ code: 'S-1', mass: 12 }, { code: 'S-2', mass: 7.5 }] } });
    for (const s of ['Sample 1', 'S-1', '12', 'Sample 2', 'S-2', '7.5']) expect(t).toContain(s);
  });

  it('prints the empty item as before when nothing was entered', () => {
    expect(text(form([repeater]))).toContain('Sample');
  });
});

describe('a signature in the filled report', () => {
  // A one-pixel PNG: what a signature pad stores.
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const signature: FieldDefinition = { id: 's', name: 's', type: 'signature', props: { label: 'Tested by' } };

  it('draws the picture', () => {
    const stream = pages(form([signature]), { values: { s: PNG } }).join('\n');
    expect(stream).toMatch(/\/I\d+ Do/);
  });

  it('never fetches one that isn’t a PNG or JPEG data URL, and draws an empty box for it', () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const open = vi.spyOn(XMLHttpRequest.prototype, 'open');
    for (const value of ['https://evil.example/sig.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,"onload=x', 'Approved by the CEO', true]) {
      const stream = pages(form([signature]), { values: { s: value } }).join('\n');
      expect(stream).not.toMatch(/\/I\d+ Do/);
      expect(drawn(stream)).toEqual(['Tested by', 'Page 1 of 1']);
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('draws an empty box when there is none: no placeholder, and never “signed”', () => {
    for (const values of [undefined, {}, { s: '' }, { s: null }]) {
      const stream = pages(form([signature]), values ? { values } : {}).join('\n');
      expect(drawn(stream)).toEqual(['Tested by', 'Page 1 of 1']);
      expect(stream).toMatch(/\bB\n/); // the box, framed and filled
    }
  });

  it('prints the name and date the approval puts in the values, and its approval in the box, as given', () => {
    const block: FieldDefinition[] = [
      signature,
      { id: 'n', name: 'n', type: 'text', props: { label: 'Name' } },
      { id: 'd', name: 'd', type: 'text', props: { label: 'Date' } },
    ];
    const out = drawn(pages(form(block), {
      values: { n: 'Jane Doe', d: '10 Nov 2026' },
      approvals: { s: 'Approved in KraftWizard by Jane Doe on 10 Nov 2026' },
    }).join('\n'));
    expect(out).toEqual(['Tested by', 'Approved in KraftWizard by Jane Doe on 10 Nov 2026', 'Name', 'Jane Doe', 'Date', '10 Nov 2026', 'Page 1 of 1']);
    expect(out.join(' ')).not.toMatch(/signed|e-signature/i);
  });

  it('keys an approval by the signature’s name, and lets a picture stand over it', () => {
    const named: FieldDefinition = { ...signature, id: 'sig-1', name: 'tested_sig' };
    expect(text(form([named]), { approvals: { 'sig-1': 'By id' } })).not.toContain('By id');
    expect(text(form([named]), { approvals: { tested_sig: 'By name' } })).toContain('By name');
    const stream = pages(form([named]), { values: { tested_sig: PNG }, approvals: { tested_sig: 'By name' } }).join('\n');
    expect(stream).toMatch(/\/I\d+ Do/);
    expect(drawn(stream)).not.toContain('By name');
  });
});

describe('a controlled document’s details', () => {
  const doc = { number: 'QA-17', revision: 'C', issued: '2026-03-01', header: 'Made-up Labs', footer: 'Uncontrolled when printed' };

  it('are on every page: its header and number above, its footer below', () => {
    const many = Array.from({ length: 40 }, (_, i): FieldDefinition => ({ id: `f${String(i)}`, name: `f${String(i)}`, type: 'text', props: { label: `Field ${String(i)}` } }));
    const out = pages(form(many, { document: doc }));
    expect(out.length).toBeGreaterThan(1);
    for (const page of out) expect(drawn(page)).toEqual(expect.arrayContaining(['Made-up Labs', 'No. QA-17  ·  Rev. C  ·  Issued 2026-03-01', 'Uncontrolled when printed']));
  });

  it('leave out what isn’t given', () => {
    const t = text(form([], { document: { number: 'QA-1' } }));
    expect(t).toContain('No. QA-1');
    expect(t.some((s) => s.includes('Rev.'))).toBe(false);
  });

  it('are not drawn for a form that has none', () => {
    expect(text(form([{ id: 'a', name: 'a', type: 'text', props: { label: 'A' } }])).some((s) => s.startsWith('No. '))).toBe(false);
  });
});

describe('light and dark', () => {
  it('prints the same page for a form in a dark theme as in a light one: paper is light', () => {
    const fields = [SHEET];
    const light = pages(form(fields, { settings: { theme: 'light' } }), { values: VALUES });
    const dark = pages(form(fields, { settings: { theme: { base: 'dark', primary: '#7c3aed' }, colorScheme: 'dark' } as FormSchema['settings'] }), { values: VALUES });
    expect(dark).toEqual(light);
    expect(light.join('\n')).toContain('0.094 0.094 0.106 rg');
  });
});
