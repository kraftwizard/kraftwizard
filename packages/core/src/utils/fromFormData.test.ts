import { describe, it, expect } from 'vitest';
import { fromFormData } from './fromFormData';
import type { FormSchema } from '../types/schema';

/**
 * Posted `FormData` read as the values the form held (F-14), as a server
 * meets it without the components: the round trip through `toFormData` is
 * tested in the components.
 */

const schema: FormSchema = {
  id: 'order',
  version: '1',
  fields: [
    { id: 'name', name: 'name', type: 'text' },
    { id: 'qty', name: 'qty', type: 'number' },
    { id: 'gift', name: 'gift', type: 'checkbox' },
    { id: 'size', name: 'size', type: 'select', props: { options: [{ value: 1, label: 'S' }, { value: 2, label: 'M' }] } },
    { id: 'extras', name: 'extras', type: 'checkboxGroup', props: { options: ['wrap', 'card'] } },
    { id: 'when', name: 'when', type: 'dateRange' },
    { id: 'photo', name: 'photo', type: 'file' },
    { id: 'box', name: 'box', type: 'container', children: [{ id: 'note', name: 'note', type: 'textarea' }] },
    { id: 'lines', name: 'lines', type: 'repeater', children: [{ id: 'sku', name: 'sku', type: 'text' }, { id: 'doc', name: 'doc', type: 'file' }] },
  ],
};

const data = (entries: Array<[string, string | Blob]>) => {
  const form = new FormData();
  for (const [key, value] of entries) form.append(key, value);
  return form;
};

describe('fromFormData', () => {
  it('reads each entry as its type’s value', () => {
    const photo = new File(['p'], 'photo.png', { type: 'image/png' });
    const values = fromFormData(
      schema,
      data([
        ['name', '0123'],
        ['qty', '3'],
        ['gift', 'true'],
        ['size', '2'],
        ['extras', '["wrap"]'],
        ['when', '{"start":"2026-01-01"}'],
        ['photo', photo],
        ['note', 'Inside a container'],
      ])
    );
    expect(values).toEqual({
      name: '0123',
      qty: 3,
      gift: true,
      size: 2,
      extras: ['wrap'],
      when: { start: '2026-01-01' },
      photo: [{ name: 'photo.png', size: 1, type: 'image/png', file: photo }],
      note: 'Inside a container',
    });
  });

  it('keeps as text what is not its type’s value, and reads false and an option’s own value', () => {
    expect(fromFormData(schema, data([['qty', ' '], ['gift', 'false'], ['size', '1'], ['when', '{oops']]))).toEqual({
      qty: ' ',
      gift: false,
      size: 1,
      when: '{oops',
    });
    expect(fromFormData(schema, data([['qty', 'many'], ['gift', 'on'], ['size', '9']]))).toEqual({ qty: 'many', gift: 'on', size: '9' });
  });

  it('reads one entry per item as a list, and one value alone as a list of it', () => {
    expect(fromFormData(schema, data([['extras', 'wrap'], ['extras', 'card']])).extras).toEqual(['wrap', 'card']);
    expect(fromFormData(schema, data([['extras', 'card']])).extras).toEqual(['card']);
  });

  it('puts a repeater item’s files back beside their details, and nowhere else', () => {
    const doc = new File(['d'], 'doc.txt');
    const values = fromFormData(
      schema,
      data([
        ['lines', JSON.stringify([{ sku: 'A', doc: [{ name: 'doc.txt', size: 1, type: '' }] }, { sku: 'B', doc: 'none' }])],
        ['lines.0.doc', doc],
        ['lines.1.doc', doc],
        ['lines.0.doc.deeper', doc],
        ['lines.x.doc', doc],
        ['lines.0.missing', doc],
        ['ghost.0.doc', doc],
      ])
    );
    expect(values.lines).toEqual([{ sku: 'A', doc: [{ name: 'doc.txt', size: 1, type: '', file: doc }] }, { sku: 'B', doc: 'none' }]);
    expect(values).not.toHaveProperty('ghost');
  });

  it('reads nothing from a schema without a field list', () => {
    expect(fromFormData({ fields: undefined as never }, data([['name', 'x']]))).toEqual({});
  });
});
