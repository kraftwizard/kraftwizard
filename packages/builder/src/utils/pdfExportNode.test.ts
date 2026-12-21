import { describe, it, expect, beforeAll } from 'vitest';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { exportFormToPDF } from '../pdf-export';

/**
 * The filled report on a server: plain Node, no DOM. What a host storing the
 * report as a signed record needs: it runs, it reads back as bytes, and the
 * same form and values give the same bytes once the file's date and ID are
 * fixed, which jsPDF would otherwise set to now and at random.
 */

beforeAll(() => registerAllComponents());

const schema: FormSchema = {
  id: 'record', version: '1.0.0', title: 'Drain log', document: { number: 'QA-9', revision: 'B' },
  fields: [
    { id: 't', name: 't', type: 'table', props: { label: 'Readings', columns: [{ id: 'a', header: 'A', type: 'number' }, { id: 'b', header: 'B', kind: 'computed', expression: 'a * 2', decimals: 1 }] } },
    { id: 'total', name: 'total', type: 'number', props: { label: 'Total' }, computed: { expression: 'sumOf(t, "b")' } },
  ],
};
const values = { t: [{ a: 2, b: 4 }, { a: 3, b: 6 }], total: 10 };

const record = (v: Record<string, unknown>) => {
  const doc = exportFormToPDF(schema, { values: v });
  doc.setCreationDate(new Date('2026-11-09T00:00:00Z'));
  doc.setFileId('0123456789ABCDEF0123456789ABCDEF');
  return new Uint8Array(doc.output('arraybuffer'));
};

describe('the filled report, in Node with no DOM', () => {
  it('runs, and reads back as a PDF’s bytes', () => {
    expect(typeof document).toBe('undefined');
    const bytes = record(values);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(bytes.byteLength).toBeGreaterThan(1000);
  });

  it('gives the same bytes for the same form and values, once its date and ID are fixed', () => {
    expect(record(values)).toEqual(record(values));
    expect(record({ ...values, total: 11 })).not.toEqual(record(values));
  });

  it('prints a computed value that has none as blank, never as 0', () => {
    const doc = exportFormToPDF(schema, { values: { t: [{ a: 2, b: null }], total: null } }) as unknown as { internal: { pages: Array<string[] | undefined> } };
    const drawn = doc.internal.pages.flatMap((p) => p ?? []).join('\n');
    const texts = [...drawn.matchAll(/\((.*?)\)\s*Tj/g)].map((m) => m[1]);
    expect(texts).toContain('2');
    expect(texts).not.toContain('0');
    expect(texts).not.toContain('0.0');
  });
});
