// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import type { FormSchema, FieldDefinition } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { exportFormToPDF } from './pdfExport';

/**
 * The PDF is drawn, not rendered from the DOM, so nothing else in the suite
 * would notice it regressing. These assert the properties that actually broke:
 * geometry in the right unit, column widths applied once, static content not
 * framed as an input, and characters that survive Helvetica.
 *
 * Geometry is read back out of the generated content stream — jsPDF has no
 * inspection API, but the stream is plain text for these operators.
 */

beforeAll(() => registerAllComponents());

const schemaOf = (fields: FieldDefinition[], extra: Partial<FormSchema> = {}): FormSchema => ({
  id: 'pdf-test',
  version: '1.0.0',
  settings: {},
  fields,
  ...extra,
});

/** The uncompressed page content streams. */
function streamOf(schema: FormSchema, config = {}): string {
  const doc = exportFormToPDF(schema, config) as unknown as {
    internal: { pages: string[][] };
  };
  return doc.internal.pages.flat().join('\n');
}

/**
 * Bounding box of every painted path, as [x, y, w, h] in PDF points.
 *
 * `roundedRect` emits bezier curves rather than a `re` operator, so the path
 * is accumulated from its construction operators and flushed when it is
 * painted. Control points of a rounded corner lie inside the rectangle, so
 * including them does not inflate the bounds.
 */
function rectangles(schema: FormSchema, config = {}): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = [];
  let xs: number[] = [];
  let ys: number[] = [];

  const flush = () => {
    if (xs.length) {
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      out.push([x, y, Math.max(...xs) - x, Math.max(...ys) - y]);
    }
    xs = [];
    ys = [];
  };

  for (const line of streamOf(schema, config).split('\n')) {
    const parts = line.trim().split(/\s+/);
    const op = parts[parts.length - 1];
    const nums = parts.slice(0, -1).map(Number);
    if (nums.some(Number.isNaN)) {
      if (/^[SsfFbBn]\*?$/.test(op)) flush();
      continue;
    }

    if (op === 're' && nums.length === 4) {
      xs.push(nums[0], nums[0] + nums[2]);
      ys.push(nums[1], nums[1] + nums[3]);
    } else if ((op === 'm' || op === 'l') && nums.length === 2) {
      xs.push(nums[0]);
      ys.push(nums[1]);
    } else if (op === 'c' && nums.length === 6) {
      xs.push(nums[0], nums[2], nums[4]);
      ys.push(nums[1], nums[3], nums[5]);
    } else if (/^[SsfFbBn]\*?$/.test(op)) {
      flush();
    }
  }
  flush();
  return out;
}

/** Every string drawn with Tj, unescaped. */
function drawnText(schema: FormSchema, config = {}): string[] {
  return [...streamOf(schema, config).matchAll(/\((.*?)\)\s*Tj/g)].map((m) =>
    m[1].replace(/\\([()\\])/g, '$1')
  );
}

const PT_PER_MM = 72 / 25.4;

describe('column layout', () => {
  const threeUp = [
    { id: 'a', name: 'a', type: 'text', props: { label: 'A', columnSpan: 4 } },
    { id: 'b', name: 'b', type: 'text', props: { label: 'B', columnSpan: 4 } },
    { id: 'c', name: 'c', type: 'text', props: { label: 'C', columnSpan: 4 } },
  ];

  it('gives each field of a three-column row about a third of the content width', () => {
    const boxes = rectangles(schemaOf(threeUp)).filter((r) => r[3] > 0);
    // A4 is 210mm; the default 16mm margins leave 178mm of content.
    const contentMm = 210 - 16 * 2;
    const expected = ((contentMm - 8) / 3) * PT_PER_MM;

    const wide = boxes.filter((b) => Math.abs(b[2] - expected) < 4);
    // Previously the span was divided in twice, so each 57mm column was drawn
    // at 19mm and this found nothing.
    expect(wide.length, `no box near ${expected.toFixed(0)}pt in ${JSON.stringify(boxes)}`).toBe(3);
  });

  it('lays a half/half pair out evenly', () => {
    const boxes = rectangles(
      schemaOf([
        { id: 'a', name: 'a', type: 'text', props: { label: 'A', columnSpan: 6 } },
        { id: 'b', name: 'b', type: 'text', props: { label: 'B', columnSpan: 6 } },
      ])
    ).filter((r) => r[3] > 0);

    expect(boxes).toHaveLength(2);
    expect(Math.abs(boxes[0][2] - boxes[1][2])).toBeLessThan(1);
  });

  it('makes a 8/4 split visibly uneven in the right direction', () => {
    const boxes = rectangles(
      schemaOf([
        { id: 'a', name: 'a', type: 'text', props: { label: 'Wide', columnSpan: 8 } },
        { id: 'b', name: 'b', type: 'text', props: { label: 'Narrow', columnSpan: 4 } },
      ])
    ).filter((r) => r[3] > 0);

    expect(boxes).toHaveLength(2);
    expect(boxes[0][2]).toBeGreaterThan(boxes[1][2] * 1.6);
  });
});

describe('label and control geometry', () => {
  it('draws the control below its label, not on top of it', () => {
    // The original mixed points and millimetres, offsetting every box ~11mm
    // upward so it covered the label above it.
    const boxes = rectangles(
      schemaOf([{ id: 'a', name: 'a', type: 'text', props: { label: 'Sample number' } }])
    ).filter((r) => r[3] > 0);

    expect(boxes).toHaveLength(1);
    const [, y, , h] = boxes[0];
    // PDF y grows upward from the bottom edge, so a box that sits below the
    // label has a *lower* top edge than the page top minus the margin.
    const pageTopPt = 297 * PT_PER_MM;
    const boxTop = y + h;
    expect(boxTop).toBeLessThan(pageTopPt - 16 * PT_PER_MM);
    expect(h).toBeGreaterThan(4 * PT_PER_MM);
    expect(h).toBeLessThan(12 * PT_PER_MM);
  });

  it('keeps a control inside the page margins', () => {
    const boxes = rectangles(
      schemaOf([{ id: 'a', name: 'a', type: 'textarea', props: { label: 'Notes' } }])
    ).filter((r) => r[3] > 0);

    for (const [x, , w] of boxes) {
      expect(x).toBeGreaterThanOrEqual(16 * PT_PER_MM - 1);
      expect(x + w).toBeLessThanOrEqual((210 - 16) * PT_PER_MM + 1);
    }
  });
});

describe('static content is not an input', () => {
  const staticTypes: FieldDefinition[] = [
    { id: 'sp', type: 'spacer', props: { label: 'Spacer' } },
    { id: 'hd', type: 'heading', props: { label: 'A heading', level: 2 } },
    { id: 'dv', type: 'divider', props: {} },
    { id: 'ht', type: 'html', props: { label: 'HTML', content: '<b>Hello</b>' } },
  ];

  it.each(staticTypes.map((f) => [f.type, f] as const))(
    '%s draws no input frame',
    (_type, field) => {
      // A spacer and a heading were both framed as text boxes, which is what
      // made the export look like a form of empty inputs.
      const boxes = rectangles(schemaOf([field])).filter((r) => r[2] > 20 && r[3] > 8);
      expect(boxes).toHaveLength(0);
    }
  );

  it('renders an HTML field as its text, not its markup', () => {
    const text = drawnText(schemaOf([{ id: 'h', type: 'html', props: { content: '<b>Hello</b>' } }]));
    expect(text.join(' ')).toContain('Hello');
    expect(text.join(' ')).not.toContain('<b>');
  });

  it('still frames a genuine input', () => {
    const boxes = rectangles(
      schemaOf([{ id: 'a', name: 'a', type: 'text', props: { label: 'Name' } }])
    ).filter((r) => r[2] > 20 && r[3] > 8);
    expect(boxes.length).toBeGreaterThan(0);
  });
});

describe('text encoding', () => {
  it('transliterates characters Helvetica cannot draw instead of dropping them', () => {
    const text = drawnText(
      schemaOf([
        { id: 'a', name: 'a', type: 'text', props: { label: 'Password', placeholder: '••••' } },
        { id: 'b', name: 'b', type: 'text', props: { label: 'Dilution 10⁻¹' } },
        { id: 'c', type: 'staticText', props: { content: 'N = ΣC / ΣV × Vs' } },
      ])
    ).join(' ');

    // Each of these came out as '?' before, which reads as data corruption.
    expect(text).not.toContain('????');
    expect(text).toContain('10-1');
    expect(text).toContain('Sum C');
    // × is in Windows-1252, so it is drawn as itself (byte 0xD7).
    expect(text).toContain('× Vs');
  });

  it('marks a required field', () => {
    const text = drawnText(
      schemaOf([{ id: 'a', name: 'a', type: 'text', props: { label: 'Sample', required: true } }])
    );
    expect(text.some((t) => t.includes('Sample *'))).toBe(true);
  });

  it('prints an option label rather than its stored value', () => {
    const text = drawnText(
      schemaOf([
        {
          id: 'a',
          name: 'a',
          type: 'select',
          defaultValue: 'bug',
          props: {
            label: 'Area',
            options: [
              { value: 'bug', label: 'Something is broken' },
              { value: 'billing', label: 'Billing' },
            ],
          },
        },
      ])
    ).join(' ');

    expect(text).toContain('Something is broken');
  });
});

describe('structure', () => {
  it('draws a matrix as a grid with a row per row label', () => {
    const boxes = rectangles(
      schemaOf([
        {
          id: 'm',
          name: 'm',
          type: 'matrix',
          props: {
            label: 'Colony count',
            inputType: 'number',
            rows: ['Neat', '10-1', '10-2'],
            columns: ['Plate 1', 'Plate 2'],
          },
        },
      ])
    );
    // One header band plus three body rows.
    expect(boxes.length).toBeGreaterThanOrEqual(4);
  });

  it('lays a container’s children out in columns like the renderer does', () => {
    const boxes = rectangles(
      schemaOf([
        {
          id: 'p',
          type: 'panel',
          props: { label: 'Group' },
          children: [
            { id: 'a', name: 'a', type: 'text', props: { label: 'A', columnSpan: 6 } },
            { id: 'b', name: 'b', type: 'text', props: { label: 'B', columnSpan: 6 } },
          ],
        },
      ])
    ).filter((r) => r[3] > 4 && r[3] < 30);

    expect(boxes).toHaveLength(2);
    // Side by side: same top edge, different left edge.
    expect(Math.abs(boxes[0][1] - boxes[1][1])).toBeLessThan(2);
    expect(Math.abs(boxes[0][0] - boxes[1][0])).toBeGreaterThan(20);
  });

  it('paginates a long form and numbers every page', () => {
    const many: FieldDefinition[] = Array.from({ length: 40 }, (_, i) => ({
      id: `f${i}`,
      name: `f${i}`,
      type: 'text',
      props: { label: `Field ${i}` },
    }));
    const doc = exportFormToPDF(schemaOf(many));
    const pages = doc.getNumberOfPages();

    expect(pages).toBeGreaterThan(1);
    const text = drawnText(schemaOf(many)).join(' ');
    expect(text).toContain(`Page 1 of ${pages}`);
    expect(text).toContain(`Page ${pages} of ${pages}`);
  });

  it('produces a real PDF for every shipped example', async () => {
    const { examples } = await import('../../../demo/src/data/exampleSchemas');
    for (const example of examples) {
      const doc = exportFormToPDF(example.schema);
      const bytes = doc.output('arraybuffer') as ArrayBuffer;
      expect(bytes.byteLength, `${example.id} produced no output`).toBeGreaterThan(1000);
      expect(doc.getNumberOfPages()).toBeGreaterThan(0);
    }
  });
});

describe('text beyond Latin-1 (BLD-19)', () => {
  // Helvetica draws Windows-1252, but everything beyond Latin-1 became '?'
  // ("even €"), control characters were deleted rather than spaced, there
  // was no way to supply a font for other scripts, and the preview exported
  // an empty form whatever had been entered. The font option is tested in
  // pdfExportFont.test.ts, which needs jsPDF wrapped.

  /** The drawn strings, read back as Windows-1252 (one byte per character). */
  const decoded = (schema: FormSchema, config = {}) =>
    drawnText(schema, config).map((t) =>
      new TextDecoder('windows-1252').decode(Uint8Array.from(t, (c) => c.charCodeAt(0)))
    );

  it('draws Windows-1252 characters as themselves', () => {
    const text = decoded(
      schemaOf([{ id: 'a', name: 'a', type: 'text', props: { label: 'Price € 5 — “net” • 10…™' } }])
    ).join(' ');
    expect(text).toContain('Price € 5 — “net” • 10…™');
  });

  it('turns control characters into spaces', () => {
    const text = drawnText(
      schemaOf([{ id: 'c', type: 'staticText', props: { content: 'first line\nsecond line' } }])
    ).join(' ');
    expect(text).toContain('first line second line');
  });

  it('prints the values it is given instead of the defaults', () => {
    const text = drawnText(
      schemaOf([
        { id: 'n', name: 'name', type: 'text', defaultValue: 'Default', props: { label: 'Name' } },
        { id: 'c', name: 'colour', type: 'select', props: { label: 'Colour', options: [{ value: 'r', label: 'Red' }] } },
      ]),
      { values: { name: 'Ada Lovelace', colour: 'r' } }
    ).join(' ');
    expect(text).toContain('Ada Lovelace');
    expect(text).not.toContain('Default');
    expect(text).toContain('Red');
  });
});

describe('long text (BLD-19)', () => {
  // A long answer was cut off at the box's last row, and a note taller than
  // a page ran off its bottom edge: the PDF is a record, so all of it shows.
  const numbered = (count: number) => Array.from({ length: count }, (_, i) => `line ${i + 1}`).join('\n');
  const pages = (schema: FormSchema, config = {}) =>
    (exportFormToPDF(schema, config) as unknown as { getNumberOfPages(): number }).getNumberOfPages();

  it('shows a whole answer longer than the box’s rows', () => {
    const schema = schemaOf([{ id: 'a', name: 'story', type: 'textarea', props: { label: 'Story', rows: 4 } }]);
    const drawn = drawnText(schema, { values: { story: numbered(20) } });
    // Each typed line on its own printed line, not run together.
    expect(drawn).toContain('line 1');
    expect(drawn).toContain('line 20');
    expect(pages(schema, { values: { story: numbered(20) } })).toBe(1);
  });

  it('carries an answer taller than a page onto the next ones', () => {
    const schema = schemaOf([{ id: 'a', name: 'story', type: 'textarea', props: { label: 'Story' } }]);
    const values = { story: numbered(300) };
    const text = drawnText(schema, { values }).join(' ');
    expect(text).toContain('Story');
    expect(text).toContain('line 1 ');
    expect(text).toContain('line 300');
    expect(pages(schema, { values })).toBeGreaterThan(2);
  });

  it('carries a note taller than a page onto the next ones', () => {
    const content = Array.from({ length: 1500 }, (_, i) => `Sentence ${i + 1}.`).join(' ');
    const schema = schemaOf([{ id: 'n', type: 'staticText', props: { content } }]);
    const text = drawnText(schema).join(' ');
    expect(text).toContain('Sentence 1.');
    expect(text).toContain('Sentence 1500.');
    // About four pages of text: moving it whole to a second page is not enough.
    expect(pages(schema)).toBeGreaterThan(2);
  });
});

describe('right to left (BLD-19)', () => {
  // The layout ignored the form's direction: a Hebrew or Arabic form came
  // out left-aligned, its first field on the left, its tick boxes before
  // their labels.
  const pair = [
    { id: 'a', name: 'a', type: 'text', props: { label: 'First', columnSpan: 6 } },
    { id: 'b', name: 'b', type: 'text', props: { label: 'Second', columnSpan: 6 } },
  ];
  const rtl = { settings: { direction: 'rtl' as const } };
  const PAGE = 210 * PT_PER_MM;
  const RIGHT_MARGIN = (210 - 16) * PT_PER_MM;

  /** Where a string starts, in points, as written before its Tj. */
  const textX = (schema: FormSchema, text: string, config = {}) => {
    const match = new RegExp(`([\\d.]+) [\\d.]+ Td\\n\\(${text}\\) Tj`).exec(streamOf(schema, config));
    return Number(match?.[1]);
  };

  /** The straight lines drawn, as [x1, y1, x2, y2] in points. */
  const segments = (schema: FormSchema, config = {}) =>
    [...streamOf(schema, config).matchAll(/([\d.]+) ([\d.]+) m\n([\d.]+) ([\d.]+) l\nS/g)].map((m) => m.slice(1).map(Number));

  it('puts the first field of a row on the right', () => {
    const [first, second] = rectangles(schemaOf(pair, rtl)).filter((r) => r[3] > 0);
    expect(first[0]).toBeGreaterThan(second[0]);
    expect(first[0] + first[2]).toBeCloseTo(RIGHT_MARGIN, 0);
  });

  it('sets labels from the right margin', () => {
    expect(textX(schemaOf(pair, rtl), 'First')).toBeGreaterThan(PAGE / 2);
    expect(textX(schemaOf(pair), 'First')).toBeCloseTo(16 * PT_PER_MM, 0);
  });

  it('takes the direction from the config over the schema', () => {
    const [ltrFirst, ltrSecond] = rectangles(schemaOf(pair, rtl), { direction: 'ltr' }).filter((r) => r[3] > 0);
    expect(ltrFirst[0]).toBeLessThan(ltrSecond[0]);
    const [rtlFirst, rtlSecond] = rectangles(schemaOf(pair), { direction: 'rtl' }).filter((r) => r[3] > 0);
    expect(rtlFirst[0]).toBeGreaterThan(rtlSecond[0]);
  });

  it('puts a tick box after its label, with the tick the right way round', () => {
    const schema = schemaOf([{ id: 'k', name: 'agree', type: 'checkbox', props: { label: 'Agree' } }], rtl);
    const values = { values: { agree: true } };
    const [shortArm, longArm] = segments(schema, values);
    // The box sits at the right margin, its label to its left.
    expect(shortArm[0]).toBeGreaterThan(textX(schema, 'Agree', values));
    // A tick: down to the right, then a longer stroke up to the right.
    expect(shortArm[2]).toBeGreaterThan(shortArm[0]);
    expect(shortArm[3]).toBeLessThan(shortArm[1]);
    expect(longArm[2]).toBeGreaterThan(longArm[0]);
    expect(longArm[3]).toBeGreaterThan(longArm[1]);
  });

  it('hands back a document that draws where it is told', () => {
    const doc = exportFormToPDF(schemaOf(pair, rtl)) as unknown as {
      rect(x: number, y: number, w: number, h: number): void;
      internal: { pages: string[][] };
    };
    doc.rect(10, 10, 5, 5);
    const last = doc.internal.pages.flat().filter((line) => / re$/.test(line)).pop();
    expect(Number(last?.split(' ')[0])).toBeCloseTo(10 * PT_PER_MM, 1);
  });
});

describe('matrix rows with keys (FLD-25)', () => {
  it('prints the labels of `{ value, label }` rows and columns', () => {
    const text = drawnText(
      schemaOf([
        {
          id: 'm',
          name: 'grid',
          type: 'matrix',
          props: { label: 'Grid', rows: [{ value: 'q1', label: 'Service' }], columns: [{ value: 'g', label: 'Good' }] },
        },
      ])
    );
    expect(text).toContain('Service');
    expect(text).toContain('Good');
    expect(text.join(' ')).not.toContain('[object Object]');
  });
});
