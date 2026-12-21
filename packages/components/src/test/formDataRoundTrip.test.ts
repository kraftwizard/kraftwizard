import { describe, it, expect } from 'vitest';
import type { FormSchema } from '@kraftwizard/forms-core';
import { fromFormData, validateValues } from '@kraftwizard/forms-core/server/validate';
import { toFormData } from '../toFormData';

/**
 * `FormData` and back (F-14). `toFormData` writes a number as `"3"`, a tick
 * box as `"true"` and a list as JSON text, and a server had no way back:
 * `validateValues` refused every one of them as the wrong shape, or took a
 * choice of `2` as the text `"2"`.
 */

const schema: FormSchema = {
  id: 'order',
  version: '1.0.0',
  fields: [
    { id: 'name', name: 'name', type: 'text', props: { label: 'Name' } },
    { id: 'zip', name: 'zip', type: 'text', props: { label: 'Zip' } },
    { id: 'qty', name: 'qty', type: 'number', props: { label: 'Quantity', min: 1 } },
    { id: 'gift', name: 'gift', type: 'checkbox', props: { label: 'Gift' } },
    { id: 'size', name: 'size', type: 'select', props: { label: 'Size', options: [{ value: 1, label: 'S' }, { value: 2, label: 'M' }] } },
    { id: 'extras', name: 'extras', type: 'checkboxGroup', props: { label: 'Extras', options: ['wrap', 'card'] } },
    { id: 'when', name: 'when', type: 'dateRange', props: { label: 'When' } },
    { id: 'photo', name: 'photo', type: 'file', props: { label: 'Photo' } },
    {
      id: 'lines',
      name: 'lines',
      type: 'repeater',
      props: { label: 'Lines' },
      children: [
        { id: 'sku', name: 'sku', type: 'text', props: { label: 'SKU' } },
        { id: 'count', name: 'count', type: 'number', props: { label: 'Count' } },
        { id: 'doc', name: 'doc', type: 'file', props: { label: 'Document' } },
      ],
    },
  ],
};

const file = (name: string) => new File(['x'], name, { type: 'text/plain' });
const info = (f: File) => ({ name: f.name, size: f.size, type: f.type, file: f });

describe('fromFormData (F-14)', () => {
  it('gives back the values toFormData was given, files included, and they validate', async () => {
    const photo = file('photo.txt');
    const doc = file('doc.txt');
    const values = {
      name: 'Ada',
      zip: '01234',
      qty: 3,
      gift: true,
      size: 2,
      extras: ['wrap', 'card'],
      when: { start: '2026-01-01', end: '2026-01-02' },
      photo: [info(photo)],
      lines: [{ sku: 'A1', count: 2, doc: [info(doc)] }],
    };
    const back = fromFormData(schema, toFormData(values));
    expect(back).toEqual(values);
    expect(await validateValues(schema, back)).toMatchObject({ valid: true });

    // What a server read without it: every typed value as text.
    const raw = Object.fromEntries(toFormData(values).entries());
    expect((await validateValues(schema, raw)).valid).toBe(false);
  });

  it('reads an HTML form’s repeated entries as a list, and keeps text that is not its type’s value as text', async () => {
    const data = new FormData();
    data.append('extras', 'wrap');
    data.append('extras', 'card');
    data.append('qty', 'lots');
    data.append('gift', 'yes');
    data.append('when', '{not json');
    data.append('unknown', 'dropped');
    const back = fromFormData(schema, data);
    expect(back).toEqual({ extras: ['wrap', 'card'], qty: 'lots', gift: 'yes', when: '{not json' });
    const result = await validateValues(schema, back);
    expect(result.valid).toBe(false);
    expect(Object.keys(result.errors).sort()).toEqual(['gift', 'qty', 'when']);
  });

  it('keeps a file name in the path from reaching anything but the item it names', () => {
    const data = new FormData();
    data.append('lines', JSON.stringify([{ sku: 'A1', doc: [{ name: 'a', size: 1, type: '' }] }]));
    data.append('lines.__proto__.doc', file('evil.txt'));
    data.append('lines.7.doc', file('nowhere.txt'));
    const back = fromFormData(schema, data);
    expect(back.lines).toEqual([{ sku: 'A1', doc: [{ name: 'a', size: 1, type: '' }] }]);
    expect(({} as Record<string, unknown>).doc).toBeUndefined();
  });
});
