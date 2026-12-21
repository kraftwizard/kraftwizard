// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import type { FormSchema, FieldDefinition } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { exportFormToPDF } from './pdfExport';

/**
 * ☐ ☒ ✓ drawn as shapes wherever they're printed, so they come out right
 * whatever the font: Helvetica has none of them, and nor has Noto Sans. Read
 * back from the content stream: where each piece of text starts, and the
 * boxes and lines drawn, in points from the bottom of the page.
 */

beforeAll(() => registerAllComponents());

const K = 72 / 25.4;
const form = (fields: FieldDefinition[], extra: Partial<FormSchema> = {}): FormSchema => ({ id: 'marks', version: '1.0.0', settings: {}, fields, ...extra });
const text = (id: string, label: string, more: object = {}): FieldDefinition => ({ id, name: id, type: 'text', props: { label }, ...more });
const n = '(-?[\\d.]+)';

type Doc = ReturnType<typeof exportFormToPDF>;
function read(schema: FormSchema, config = {}) {
  const doc = exportFormToPDF(schema, config);
  const { pages } = doc.internal as unknown as { pages: Array<string[] | undefined> };
  const stream = pages.slice(1).map((p) => (p ?? []).join('\n')).join('\n');
  const texts = [...stream.matchAll(new RegExp(`${n} ${n} Td\\n\\((.*?)\\) Tj`, 'g'))].map((m) => ({ x: +m[1], y: +m[2], text: m[3] }));
  const boxes = [...stream.matchAll(new RegExp(`${n} ${n} ${n} ${n} re\\nS`, 'g'))].map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4] }));
  const lines = [...stream.matchAll(new RegExp(`${n} ${n} m\\n${n} ${n} l\\nS`, 'g'))].map((m) => ({ x1: +m[1], y1: +m[2], x2: +m[3], y2: +m[4] }));
  return { doc, stream, texts, boxes, lines };
}

/** Where a mark at `index` of `line` should sit, in points, as the export lays it out: two spaces wide, the shape centred in them. */
function expected(doc: Doc, startPt: number, line: string, index: number, pt: number, style: 'bold' | 'normal') {
  doc.setFont('helvetica', style).setFontSize(pt);
  const s = (pt / K) * 0.62;
  const flat = line.replace(/[☐☒✓]/g, '  ');
  return { x: startPt + (doc.getTextWidth(flat.slice(0, index)) + (doc.getTextWidth('  ') - s) / 2) * K, size: s * K };
}

const near = (a: number, b: number, by = 0.6) => Math.abs(a - b) <= by;

describe('☐ ☒ ✓ in printed text, with Helvetica', () => {
  it('draw a box with an X where ☒ was, sized and aligned to the text, and the rest prints as before', () => {
    const { doc, texts, boxes, lines } = read(form([text('a', 'Checked ☒ ok')]));
    const label = texts.find((t) => t.text === 'Checked    ok');
    expect(label).toBeDefined();
    expect(texts.map((t) => t.text).join(' ')).not.toMatch(/[☐☒✓?]/u);
    const want = expected(doc, label!.x, 'Checked ☒ ok', 8, 9, 'bold');
    const box = boxes.find((b) => near(b.w, want.size, 0.05));
    expect(box).toBeDefined();
    expect(near(box!.x, want.x)).toBe(true);
    // Its bottom on the baseline (jsPDF gives a box's top and a negative height), as tall as the text's capitals.
    expect(near(box!.y + box!.h, label!.y, 0.05)).toBe(true);
    expect(near(-box!.h, want.size, 0.05)).toBe(true);
    // The X: its two diagonals, corner to corner of the box.
    const cross = lines.filter((l) => near(Math.min(l.x1, l.x2), box!.x, 0.05) && near(Math.abs(l.x2 - l.x1), want.size, 0.05));
    expect(cross).toHaveLength(2);
  });

  it('draw ☐ as a box alone, and ✓ as a tick of two strokes with no box', () => {
    const empty = read(form([text('a', '☐ Not yet')]));
    expect(empty.boxes).toHaveLength(1);
    expect(empty.lines.filter((l) => l.x2 - l.x1 > 0 && l.y1 !== l.y2)).toHaveLength(0);
    const done = read(form([text('a', 'Done ✓')]));
    expect(done.boxes).toHaveLength(0);
    const label = done.texts.find((t) => t.text === 'Done   ');
    const want = expected(done.doc, label!.x, 'Done ✓', 5, 9, 'bold');
    const tick = done.lines.filter((l) => l.x1 >= want.x - 0.05 && l.x2 <= want.x + want.size + 0.05);
    expect(tick).toHaveLength(2);
    // Down to the baseline, then up to the top right.
    expect(tick[0].y2).toBeLessThan(tick[0].y1);
    expect(tick[1].y2).toBeGreaterThan(tick[1].y1);
  });

  it('draw in the text’s own ink', () => {
    const { stream } = read(form([text('a', 'Checked ☒')]));
    const rgb = (m: RegExpExecArray | null) => (m ? [+m[1], +m[2], +m[3]] : []);
    const fill = rgb(/([\d.]+) ([\d.]+) ([\d.]+) rg\n[^(]*\(Checked {3}\) Tj/u.exec(stream));
    const stroke = rgb(/([\d.]+) ([\d.]+) ([\d.]+) RG\n[^R]*? re\nS/u.exec(stream));
    expect(fill).toHaveLength(3);
    // jsPDF writes a stroke colour to two decimals, a fill to three.
    stroke.forEach((v, i) => expect(Math.abs(v - fill[i])).toBeLessThan(0.006));
  });

  it('align with right-aligned text: a document number at the top right', () => {
    const { doc, texts, boxes } = read(form([text('a', 'Name')], { document: { number: 'QA ☒' } }));
    const ref = texts.find((t) => t.text === 'No. QA   ');
    expect(ref).toBeDefined();
    doc.setFont('helvetica', 'normal').setFontSize(7.5);
    const right = (doc.internal.pageSize.getWidth() - 16) * K;
    // jsPDF set the text's start from its right edge; the box is in its place in it.
    expect(near(ref!.x + doc.getTextWidth('No. QA   ') * K, right)).toBe(true);
    const want = expected(doc, ref!.x, 'No. QA ☒', 7, 7.5, 'normal');
    expect(boxes.some((b) => near(b.x, want.x) && near(b.y + b.h, ref!.y, 0.05))).toBe(true);
  });

  it('follow text over several lines, one line down for each', () => {
    const area: FieldDefinition = { id: 'n', name: 'n', type: 'textarea', props: { label: 'Notes' } };
    const { boxes, lines, stream } = read(form([area]), { values: { n: 'first ☐\nsecond ✓' } });
    expect(stream).toMatch(/\(first {3}\) Tj/u);
    expect(stream).toMatch(/\(second {3}\) Tj/u);
    expect(boxes).toHaveLength(1);
    const tick = lines.filter((l) => l.y1 !== l.y2 && boxes[0] && l.y1 < boxes[0].y);
    expect(tick.length).toBe(2);
    // The second line's baseline is one line below the first's: jsPDF's own line step (TL), less the tick's dip under it.
    const step = Number(/([\d.]+) TL\n[^T]*Td\n\(first/u.exec(stream)?.[1]);
    const dip = 0.05 * boxes[0].w;
    expect(near(boxes[0].y + boxes[0].h - (Math.min(...tick.map((l) => Math.min(l.y1, l.y2))) - dip), step, 0.05)).toBe(true);
  });

  it('sit where they belong in a right-to-left form, mirrored with the text', () => {
    const ltr = read(form([text('a', '☒ Name')]));
    const rtl = read(form([text('a', '☒ Name')], { settings: { direction: 'rtl' } }));
    const width = ltr.doc.internal.pageSize.getWidth() * K;
    expect(ltr.boxes).toHaveLength(1);
    expect(rtl.boxes).toHaveLength(1);
    // The mark starts the label: at its left on a left-to-right page, at its right on a right-to-left one.
    expect(near(rtl.boxes[0].x + rtl.boxes[0].w, width - ltr.boxes[0].x, 0.05)).toBe(true);
    expect(rtl.boxes[0].x).toBeGreaterThan(width / 2);
  });

  it('come out the same in a table cell, a header and a footer', () => {
    const table: FieldDefinition = { id: 't', name: 't', type: 'table', props: { label: 'Checks', columns: [{ id: 'ok', header: 'Passed ✓', type: 'text' }] } };
    const { boxes, lines, texts } = read(form([table], { document: { header: 'Lab ☐', footer: 'Copy ☒' } }), { values: { t: [{ ok: '☒' }] } });
    expect(texts.map((t) => t.text).join(' ')).not.toMatch(/[☐☒✓?]/u);
    // ☐ in the header, ☒ in the footer and the cell: three boxes; ✓ in the column header: a tick.
    expect(boxes.filter((b) => b.w < 6)).toHaveLength(3);
    expect(lines.length).toBeGreaterThanOrEqual(2 * 2 + 2);
  });
});
